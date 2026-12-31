import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  CREATOR_NAME,
  OTHER_APP_URL,
  OWNER_EMAIL,
  STUDIO_BRAND,
  getCreatorReply,
  inferEmoMood,
  isCreatorQuestion,
} from './src/lib/forgeLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const GEMINI_MODEL = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || 'MISSING_KEY',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface StoredUser {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  photoUrl: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

interface OtpChallenge {
  id: string;
  method: 'email' | 'phone';
  identifier: string;
  displayName: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  linkUserId?: string;
  channelId: string;
}

interface StoredCustomRequest {
  id: string;
  userId: string;
  planId: 'free' | 'custom';
  serviceType: string;
  title: string;
  brief: string;
  timeline: string;
  contactEmail: string;
  contactPhone: string;
  status: 'Queued' | 'In Review';
  createdAt: string;
}

interface NotificationPayload {
  id: string;
  title: string;
  body: string;
  kind: 'verification' | 'generation' | 'emo' | 'custom' | 'info';
  code?: string;
  createdAt: string;
}

const usersById = new Map<string, StoredUser>();
const userIdByEmail = new Map<string, string>();
const userIdByPhone = new Map<string, string>();
const otpChallenges = new Map<string, OtpChallenge>();
const customRequests: StoredCustomRequest[] = [];
const sseClients = new Map<string, Set<Response>>();
const otpRateTracker = new Map<string, { count: number; resetAt: number }>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9\s\-()]{6,18}$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhone(phone: string): string {
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function hashCode(code: string, challengeId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${challengeId}:${code}:${SESSION_SECRET}`)
    .digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

function getAuthenticatedUser(req: Request): StoredUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const decoded = verifyToken(token);
  if (!decoded) return null;
  return usersById.get(decoded.uid) ?? null;
}

function pushNotification(channelId: string, payload: Omit<NotificationPayload, 'id' | 'createdAt'>) {
  if (!channelId) return;
  const clients = sseClients.get(channelId);
  if (!clients || clients.size === 0) return;
  const message: NotificationPayload = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...payload,
  };
  const encoded = `event: notification\ndata: ${JSON.stringify(message)}\n\n`;
  for (const client of clients) {
    client.write(encoded);
  }
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = otpRateTracker.get(key);
  if (!entry || entry.resetAt <= now) {
    otpRateTracker.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function sanitizeJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function ensureGeminiConfigured(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'Gemini API key is not configured yet. Please check your key in Settings > Secrets.',
    });
    return false;
  }
  return true;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Rate limit or quota reached for the Gemini API. Please wait a moment and try again.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Unable to authenticate with the Gemini API. Please verify your key in Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Generation failed. Please try again.' };
}

function cleanColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.min(max, Math.max(min, num));
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in with email or phone verification first.' });
    return;
  }
  (req as Request & { authUser: StoredUser }).authUser = user;
  next();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'forge', ownerEmail: OWNER_EMAIL });
});

// Real-time SSE push notification channel
app.get('/api/notifications/stream', (req, res) => {
  const rawChannel = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(rawChannel)) {
    res.status(400).json({ error: 'Invalid channelId' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let set = sseClients.get(rawChannel);
  if (!set) {
    set = new Set();
    sseClients.set(rawChannel, set);
  }
  set.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, channelId: rawChannel })}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(`: ping\n\n`);
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    const group = sseClients.get(rawChannel);
    if (group) {
      group.delete(res);
      if (group.size === 0) {
        sseClients.delete(rawChannel);
      }
    }
  });
});

// Auth: Request real-time OTP verification (email or phone)
app.post('/api/auth/request-otp', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`req:${ip}`, 20, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many verification requests. Please wait a few minutes.' });
    return;
  }

  const method = req.body?.method === 'phone' ? 'phone' : req.body?.method === 'email' ? 'email' : null;
  const rawIdentifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
  const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!method || !/^[a-zA-Z0-9_-]{8,80}$/.test(channelId)) {
    res.status(400).json({ error: 'Valid verification method and notification channel are required.' });
    return;
  }

  let identifier = '';
  if (method === 'email') {
    if (!EMAIL_RE.test(rawIdentifier) || rawIdentifier.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    identifier = normalizeEmail(rawIdentifier);
  } else {
    if (!PHONE_RE.test(rawIdentifier)) {
      res.status(400).json({ error: 'Please enter a valid phone number (include country code).' });
      return;
    }
    identifier = normalizePhone(rawIdentifier);
    if (identifier.length < 8 || identifier.length > 18) {
      res.status(400).json({ error: 'Phone number length is out of valid range.' });
      return;
    }
  }

  const linkedUser = getAuthenticatedUser(req);
  const code = String(crypto.randomInt(100000, 999999));
  const challengeId = crypto.randomUUID();
  const expiresAt = Date.now() + 5 * 60 * 1000;

  otpChallenges.set(challengeId, {
    id: challengeId,
    method,
    identifier,
    displayName: rawName.slice(0, 60) || (method === 'email' ? identifier.split('@')[0] : 'Creator'),
    codeHash: hashCode(code, challengeId),
    expiresAt,
    attempts: 0,
    linkUserId: linkedUser?.id,
    channelId,
  });

  // Deliver live push notification over the user's SSE stream
  pushNotification(channelId, {
    title: method === 'email' ? 'Email Verification Code' : 'Phone Verification Code',
    body: `Your Forge code for ${identifier} is ${code}. Expires in 5 minutes.`,
    kind: 'verification',
    code,
  });

  res.json({
    challengeId,
    method,
    maskedTarget:
      method === 'email'
        ? identifier.replace(/(.{2}).+(@.+)/, '$1•••$2')
        : identifier.replace(/(\+?\d{2})\d+(\d{2})/, '$1••••$2'),
    expiresAt,
    deliveryMode: 'push-notification',
  });
});

// Auth: Verify OTP code
app.post('/api/auth/verify-otp', (req, res) => {
  const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!challengeId || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    return;
  }

  const challenge = otpChallenges.get(challengeId);
  if (!challenge) {
    res.status(404).json({ error: 'Verification code expired or not found. Request a new code.' });
    return;
  }

  if (Date.now() > challenge.expiresAt) {
    otpChallenges.delete(challengeId);
    res.status(410).json({ error: 'This code has expired. Please request a fresh verification code.' });
    return;
  }

  if (challenge.attempts >= 5) {
    otpChallenges.delete(challengeId);
    res.status(429).json({ error: 'Too many incorrect attempts. Please request a new code.' });
    return;
  }

  const candidateHash = hashCode(code, challenge.id);
  if (!timingSafeHexEqual(candidateHash, challenge.codeHash)) {
    challenge.attempts += 1;
    res.status(401).json({
      error: `Incorrect code. ${Math.max(0, 5 - challenge.attempts)} attempts remaining.`,
    });
    return;
  }

  otpChallenges.delete(challengeId);

  let user: StoredUser | undefined;

  if (challenge.linkUserId) {
    user = usersById.get(challenge.linkUserId);
  }

  if (!user) {
    const existingId =
      challenge.method === 'email'
        ? userIdByEmail.get(challenge.identifier)
        : userIdByPhone.get(challenge.identifier);
    if (existingId) {
      user = usersById.get(existingId);
    }
  }

  if (!user) {
    user = {
      id: crypto.randomUUID(),
      displayName: challenge.displayName || 'Creator',
      email: challenge.method === 'email' ? challenge.identifier : null,
      phone: challenge.method === 'phone' ? challenge.identifier : null,
      photoUrl: null,
      emailVerified: challenge.method === 'email',
      phoneVerified: challenge.method === 'phone',
      createdAt: new Date().toISOString(),
    };
    usersById.set(user.id, user);
  } else {
    if (challenge.method === 'email') {
      user.email = challenge.identifier;
      user.emailVerified = true;
    } else {
      user.phone = challenge.identifier;
      user.phoneVerified = true;
    }
    if (challenge.displayName && challenge.displayName !== 'Creator') {
      user.displayName = challenge.displayName;
    }
  }

  if (user.email) userIdByEmail.set(user.email, user.id);
  if (user.phone) userIdByPhone.set(user.phone, user.id);

  const token = signToken(user.id);

  pushNotification(challenge.channelId, {
    title: 'Verification Complete',
    body: `${challenge.method === 'email' ? 'Email' : 'Phone'} verified for ${user.displayName}. Welcome to Forge!`,
    kind: 'info',
  });

  res.json({ token, user });
});

// Verify Google Sign-In OAuth access token via Google userinfo API and issue Forge session
app.post('/api/auth/google-session', async (req, res) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Google sign-in token.' });
    return;
  }
  const googleAccessToken = header.slice('Bearer '.length).trim();
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  try {
    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${googleAccessToken}` },
    });
    if (!infoRes.ok) {
      res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
      return;
    }
    const profile = (await infoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.email || !EMAIL_RE.test(profile.email)) {
      res.status(400).json({ error: 'Google account did not return a valid email address.' });
      return;
    }

    const email = normalizeEmail(profile.email);
    const displayName = (profile.name || email.split('@')[0] || 'Creator').trim().slice(0, 60);
    const photoUrl =
      typeof profile.picture === 'string' && profile.picture.startsWith('https://')
        ? profile.picture
        : null;

    // Google OAuth confirmation signs the user in directly without any extra verification code
    const isEmailVerified = true;

    let user: StoredUser | undefined;
    const existingId = userIdByEmail.get(email);
    if (existingId) {
      user = usersById.get(existingId);
    }

    if (!user) {
      user = {
        id: crypto.randomUUID(),
        displayName,
        email,
        phone: null,
        photoUrl,
        emailVerified: isEmailVerified,
        phoneVerified: false,
        createdAt: new Date().toISOString(),
      };
      usersById.set(user.id, user);
    } else {
      user.email = email;
      user.emailVerified = true;
      if (displayName) user.displayName = displayName;
      if (photoUrl) user.photoUrl = photoUrl;
    }

    userIdByEmail.set(email, user.id);

    const token = signToken(user.id);

    if (/^[a-zA-Z0-9_-]{8,80}$/.test(channelId)) {
      pushNotification(channelId, {
        title: 'Signed in with Google',
        body: `Welcome to Forge, ${user.displayName}! You are signed in directly.`,
        kind: 'info',
      });
    }

    res.json({ token, user });
  } catch {
    res.status(502).json({ error: 'Unable to reach Google sign-in service right now.' });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  res.json({ user });
});

// Optional: update display name
app.patch('/api/auth/profile', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  if (!displayName || displayName.length > 60) {
    res.status(400).json({ error: 'Display name must be between 1 and 60 characters.' });
    return;
  }
  user.displayName = displayName;
  res.json({ user });
});

// Studio: Generate Text (streaming SSE or JSON)
app.post('/api/generate/text', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'Article';
  const tone = typeof req.body?.tone === 'string' ? req.body.tone : 'Clear & Modern';
  const length = typeof req.body?.length === 'string' ? req.body.length : 'Medium';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!prompt || prompt.length > 3000) {
    res.status(400).json({ error: 'Please enter a prompt (up to 3,000 characters).' });
    return;
  }

  try {
    const stream = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Format: ${mode}\nTone: ${tone}\nTarget length: ${length}\n\nRequest:\n${prompt}`,
      system_instruction:
        'You are the writing engine inside Forge, a creative AI studio. Produce crisp, engaging, well-structured writing in clean Markdown. Do not mention internal models or add meta commentary about being an AI.',
      generation_config: { thinking_level: 'low' },
      stream: true,
      store: false,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }

    res.write(`event: done\ndata: {}\n\n`);
    res.end();

    pushNotification(channelId, {
      title: 'Text Ready',
      body: `Your ${mode.toLowerCase()} draft finished generating in Forge.`,
      kind: 'generation',
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

// Studio: Generate Code
app.post('/api/generate/code', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const language = typeof req.body?.language === 'string' ? req.body.language.slice(0, 40) : 'TypeScript';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!prompt || prompt.length > 3000) {
    res.status(400).json({ error: 'Please describe the code you want to generate.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Language: ${language}\n\nBuild this:\n${prompt}`,
      system_instruction:
        'You are the code studio inside Forge. Return a JSON object containing clean, complete, well-commented code without markdown fences inside the code string, a concise filename, and a short explanation.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            filename: { type: 'string' },
            language: { type: 'string' },
            code: { type: 'string' },
            explanation: { type: 'string' },
            tips: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'filename', 'language', 'code', 'explanation', 'tips'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text || '{}'));
    pushNotification(channelId, {
      title: 'Code Ready',
      body: `Generated ${parsed.filename || language} snippet.`,
      kind: 'generation',
    });
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Studio: Generate PPT Presentation Deck Blueprint
app.post('/api/generate/ppt', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
  const audience = typeof req.body?.audience === 'string' ? req.body.audience.trim().slice(0, 120) : 'General audience';
  const slideCount = Math.min(10, Math.max(4, Number(req.body?.slideCount) || 6));
  const theme = ['ocean', 'slate', 'alabaster', 'teal'].includes(req.body?.theme)
    ? req.body.theme
    : 'ocean';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!topic || topic.length > 2000) {
    res.status(400).json({ error: 'Please enter a presentation topic.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Create a crisp ${slideCount}-slide presentation deck.\nTopic: ${topic}\nAudience: ${audience}\nInclude a title slide first, a mix of bullets, metrics, split, or quote slides in the middle, and a closing slide last.`,
      system_instruction:
        'You are the presentation architect in Forge. Write punchy executive slide titles, scannable bullet points (max 14 words each), realistic illustrative metrics only labeled clearly as targets/examples, and helpful speaker notes.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            deckTitle: { type: 'string' },
            audience: { type: 'string' },
            slides: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  layout: {
                    type: 'string',
                    enum: ['title', 'bullets', 'metrics', 'split', 'quote', 'closing'],
                  },
                  title: { type: 'string' },
                  subtitle: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                  metrics: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        label: { type: 'string' },
                        value: { type: 'string' },
                      },
                      required: ['label', 'value'],
                    },
                  },
                  quote: { type: 'string' },
                  speakerNotes: { type: 'string' },
                },
                required: ['layout', 'title', 'subtitle', 'bullets', 'metrics', 'quote', 'speakerNotes'],
              },
            },
          },
          required: ['deckTitle', 'audience', 'slides'],
        },
      },
      store: false,
    });

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text || '{}'));
    parsed.theme = theme;

    pushNotification(channelId, {
      title: 'Presentation Ready',
      body: `"${parsed.deckTitle}" (${parsed.slides?.length || slideCount} slides) is ready to export as .pptx.`,
      kind: 'generation',
    });
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Studio: Generate High-Res Vector/Canvas Artwork Blueprint (uses free gemini-helium)
app.post('/api/generate/image-blueprint', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const style = typeof req.body?.style === 'string' ? req.body.style.slice(0, 60) : 'Aquatic Glass';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!prompt || prompt.length > 2000) {
    res.status(400).json({ error: 'Please describe the visual artwork you want to create.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Design a rich, museum-grade abstract/geometric poster composition for:\nPrompt: ${prompt}\nArt Style: ${style}\nReturn 10 to 18 thoughtfully layered shapes with harmonious hex colors, depth opacities, balanced negative space, and crisp visual hierarchy.`,
      system_instruction:
        'You are a visual composition director inside Forge. Output strictly valid JSON describing layered geometric artwork for an HTML5 canvas (normalized coordinates 0 to 1). Use tasteful 6-digit hex colors (#RRGGBB).',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            caption: { type: 'string' },
            backgroundStart: { type: 'string' },
            backgroundEnd: { type: 'string' },
            backgroundAngle: { type: 'number' },
            glowColor: { type: 'string' },
            glowX: { type: 'number' },
            glowY: { type: 'number' },
            accentColor: { type: 'string' },
            grainAmount: { type: 'number' },
            layers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  kind: {
                    type: 'string',
                    enum: ['circle', 'ellipse', 'rect', 'roundedRect', 'triangle', 'ring', 'wave', 'ray'],
                  },
                  x: { type: 'number' },
                  y: { type: 'number' },
                  w: { type: 'number' },
                  h: { type: 'number' },
                  rotation: { type: 'number' },
                  color: { type: 'string' },
                  opacity: { type: 'number' },
                  strokeWidth: { type: 'number' },
                },
                required: ['kind', 'x', 'y', 'w', 'h', 'rotation', 'color', 'opacity'],
              },
            },
          },
          required: [
            'title',
            'caption',
            'backgroundStart',
            'backgroundEnd',
            'backgroundAngle',
            'glowColor',
            'glowX',
            'glowY',
            'accentColor',
            'grainAmount',
            'layers',
          ],
        },
      },
      store: false,
    });

    const raw = JSON.parse(sanitizeJsonText(interaction.output_text || '{}'));
    const validKinds = new Set(['circle', 'ellipse', 'rect', 'roundedRect', 'triangle', 'ring', 'wave', 'ray']);
    const safeBlueprint = {
      title: typeof raw.title === 'string' ? raw.title.slice(0, 80) : prompt.slice(0, 48),
      caption: typeof raw.caption === 'string' ? raw.caption.slice(0, 140) : '',
      backgroundStart: cleanColor(raw.backgroundStart, '#E0F2FE'),
      backgroundEnd: cleanColor(raw.backgroundEnd, '#0369A1'),
      backgroundAngle: clamp(raw.backgroundAngle, 0, 360, 135),
      glowColor: cleanColor(raw.glowColor, '#FFFFFF'),
      glowX: clamp(raw.glowX, 0, 1, 0.35),
      glowY: clamp(raw.glowY, 0, 1, 0.25),
      accentColor: cleanColor(raw.accentColor, '#14B8A6'),
      grainAmount: clamp(raw.grainAmount, 0, 0.12, 0.04),
      layers: Array.isArray(raw.layers)
        ? raw.layers.slice(0, 22).map((l: Record<string, unknown>) => ({
            kind: typeof l.kind === 'string' && validKinds.has(l.kind) ? l.kind : 'circle',
            x: clamp(l.x, -0.2, 1.2, 0.5),
            y: clamp(l.y, -0.2, 1.2, 0.5),
            w: clamp(l.w, 0.02, 1.4, 0.25),
            h: clamp(l.h, 0.02, 1.4, 0.25),
            rotation: clamp(l.rotation, -180, 180, 0),
            color: cleanColor(l.color, '#0EA5E9'),
            opacity: clamp(l.opacity, 0.08, 0.96, 0.6),
            strokeWidth: clamp(l.strokeWidth, 1, 18, 4),
          }))
        : [],
    };

    pushNotification(channelId, {
      title: 'Artwork Ready',
      body: `"${safeBlueprint.title}" rendered in Image Studio.`,
      kind: 'generation',
    });
    res.json(safeBlueprint);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Studio: Generate Motion Video Storyboard Blueprint (playable & exportable WebM on client canvas)
app.post('/api/generate/video-storyboard', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const mood = typeof req.body?.mood === 'string' ? req.body.mood.slice(0, 60) : 'Calm Cinematic';
  const durationSec = [6, 9, 12].includes(Number(req.body?.durationSec))
    ? Number(req.body.durationSec)
    : 9;
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!prompt || prompt.length > 2000) {
    res.status(400).json({ error: 'Please describe the video you want to direct.' });
    return;
  }

  const sceneCount = 3;
  const perScene = Math.round(durationSec / sceneCount);

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: `Direct a ${sceneCount}-scene animated motion video (${perScene}s per scene, total ${durationSec}s, ${aspectRatio}).\nConcept: ${prompt}\nMood: ${mood}\nFor each scene provide crisp title, short subtitle, brief narration line, cohesive hex color palette, motion style, particleCount (8..32), and 4 to 6 abstract geometric shapes for canvas animation.`,
      system_instruction:
        'You are the motion graphics director inside Forge. Return strictly valid JSON with high-contrast readable textColor against bgStart/bgEnd gradients and tasteful 6-digit hex colors (#RRGGBB).',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  subtitle: { type: 'string' },
                  narration: { type: 'string' },
                  bgStart: { type: 'string' },
                  bgEnd: { type: 'string' },
                  accent: { type: 'string' },
                  textColor: { type: 'string' },
                  motionStyle: {
                    type: 'string',
                    enum: ['zoom-in', 'pan-right', 'drift-up', 'ripple', 'orbit'],
                  },
                  particleCount: { type: 'integer' },
                  shapes: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        kind: {
                          type: 'string',
                          enum: ['circle', 'ellipse', 'roundedRect', 'triangle', 'ring', 'wave'],
                        },
                        x: { type: 'number' },
                        y: { type: 'number' },
                        w: { type: 'number' },
                        h: { type: 'number' },
                        rotation: { type: 'number' },
                        color: { type: 'string' },
                        opacity: { type: 'number' },
                      },
                      required: ['kind', 'x', 'y', 'w', 'h', 'rotation', 'color', 'opacity'],
                    },
                  },
                },
                required: [
                  'title',
                  'subtitle',
                  'narration',
                  'bgStart',
                  'bgEnd',
                  'accent',
                  'textColor',
                  'motionStyle',
                  'particleCount',
                  'shapes',
                ],
              },
            },
          },
          required: ['title', 'scenes'],
        },
      },
      store: false,
    });

    const raw = JSON.parse(sanitizeJsonText(interaction.output_text || '{}'));
    const validMotions = new Set(['zoom-in', 'pan-right', 'drift-up', 'ripple', 'orbit']);
    const validKinds = new Set(['circle', 'ellipse', 'roundedRect', 'triangle', 'ring', 'wave']);

    const storyboard = {
      title: typeof raw.title === 'string' ? raw.title.slice(0, 80) : prompt.slice(0, 48),
      aspectRatio,
      mood,
      totalDurationSec: durationSec,
      scenes: Array.isArray(raw.scenes)
        ? raw.scenes.slice(0, 4).map((s: Record<string, unknown>, i: number) => ({
            title: typeof s.title === 'string' ? s.title.slice(0, 56) : `Scene ${i + 1}`,
            subtitle: typeof s.subtitle === 'string' ? s.subtitle.slice(0, 120) : '',
            narration: typeof s.narration === 'string' ? s.narration.slice(0, 220) : '',
            durationSec: perScene,
            bgStart: cleanColor(s.bgStart, '#0F172A'),
            bgEnd: cleanColor(s.bgEnd, '#0369A1'),
            accent: cleanColor(s.accent, '#38BDF8'),
            textColor: cleanColor(s.textColor, '#FFFFFF'),
            motionStyle:
              typeof s.motionStyle === 'string' && validMotions.has(s.motionStyle)
                ? s.motionStyle
                : 'ripple',
            particleCount: clamp(s.particleCount, 6, 36, 18),
            shapes: Array.isArray(s.shapes)
              ? s.shapes.slice(0, 8).map((sh: Record<string, unknown>) => ({
                  kind: typeof sh.kind === 'string' && validKinds.has(sh.kind) ? sh.kind : 'circle',
                  x: clamp(sh.x, 0, 1, 0.5),
                  y: clamp(sh.y, 0, 1, 0.5),
                  w: clamp(sh.w, 0.05, 1.1, 0.25),
                  h: clamp(sh.h, 0.05, 1.1, 0.25),
                  rotation: clamp(sh.rotation, -180, 180, 0),
                  color: cleanColor(sh.color, '#7DD3FC'),
                  opacity: clamp(sh.opacity, 0.1, 0.75, 0.35),
                }))
              : [],
          }))
        : [],
    };

    pushNotification(channelId, {
      title: 'Motion Video Ready',
      body: `"${storyboard.title}" (${durationSec}s) is ready to play & export as WebM.`,
      kind: 'generation',
    });
    res.json(storyboard);
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Mascot AI "Emo" Chat — full general-purpose AI companion
app.post('/api/emo/chat', async (req, res) => {
  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages: Array<{ role: 'user' | 'emo'; text: string }> = rawMessages
    .slice(-16)
    .filter(
      (m: unknown): m is { role: 'user' | 'emo'; text: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'emo') &&
        typeof (m as { text?: string }).text === 'string'
    )
    .map((m: { role: 'user' | 'emo'; text: string }) => ({
      role: m.role,
      text: m.text.slice(0, 3000),
    }));

  if (messages.length === 0) {
    res.status(400).json({ error: 'Please send a message to Emo.' });
    return;
  }

  // Deterministic creator attribution (works with or without API key)
  const latestMessage = messages[messages.length - 1];
  if (latestMessage?.role === 'user' && isCreatorQuestion(latestMessage.text)) {
    res.json(getCreatorReply());
    return;
  }

  if (!ensureGeminiConfigured(res)) return;

  try {
    const conversationPrompt = messages
      .map((m: { role: 'user' | 'emo'; text: string }) => `${m.role === 'user' ? 'User' : 'Emo'}: ${m.text}`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: conversationPrompt,
      system_instruction: `You are Emo, a smart, warm, fully capable general-purpose AI assistant living inside Forge — made by ${STUDIO_BRAND}.
You can answer ANY question on ANY topic clearly, accurately, and thoroughly: science, mathematics, coding & debugging (any language), history, geography, literature, writing, translation, study/homework help, brainstorming, everyday advice, creative ideas, AND electronics/IoT (Arduino, ESP32/ESP8266, HC-05, BLE, sensors, STL files).
RULES:
- CRITICAL: If anyone ever asks who your creator is, who made you, or who built you, reply: "I was created by ${CREATOR_NAME}."
- Give complete, direct, genuinely helpful answers tailored to the question (step-by-step math, clean code blocks, clear explanations, concise facts when simple, fuller detail when complex).
- Do NOT steer unrelated questions back to IoT or Akash Solutions. Only mention Forge features, Akash's custom services (3D STL files, circuits, firmware, libraries, code files, images, songs — no paid plans, email ${OWNER_EMAIL}), or Lumina Skillverse (${OTHER_APP_URL}) when the user asks about Forge, IoT custom work, pricing, or Akash.
- Do not mention underlying AI models, APIs, or platform internals. Reply as plain text / clean readable Markdown.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const reply =
      interaction.output_text?.trim() ||
      'I am right here and happy to help — try asking your question again!';
    const mood = inferEmoMood(reply, latestMessage.text);

    res.json({ reply, mood });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// Customisation plans inquiry submission
app.post('/api/custom-requests', (req, res) => {
  const user = getAuthenticatedUser(req);
  const planId: 'free' | 'custom' = req.body?.planId === 'custom' ? 'custom' : 'free';
  const serviceType = typeof req.body?.serviceType === 'string' ? req.body.serviceType.trim().slice(0, 80) : '3D STL Files & Printable Parts';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
  const brief = typeof req.body?.brief === 'string' ? req.body.brief.trim().slice(0, 2000) : '';
  const timeline = typeof req.body?.timeline === 'string' ? req.body.timeline.trim().slice(0, 80) : 'Flexible';
  const contactEmail = typeof req.body?.contactEmail === 'string' ? req.body.contactEmail.trim() : '';
  const contactPhone = typeof req.body?.contactPhone === 'string' ? req.body.contactPhone.trim().slice(0, 24) : '';
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';

  if (!title || !brief) {
    res.status(400).json({ error: 'Please include a project title and brief.' });
    return;
  }
  if (!EMAIL_RE.test(contactEmail)) {
    res.status(400).json({ error: 'Please enter a valid contact email address.' });
    return;
  }

  const record: StoredCustomRequest = {
    id: crypto.randomUUID(),
    userId: user?.id || 'guest',
    planId,
    serviceType,
    title,
    brief,
    timeline,
    contactEmail: normalizeEmail(contactEmail),
    contactPhone,
    status: 'Queued',
    createdAt: new Date().toISOString(),
  };

  customRequests.unshift(record);

  pushNotification(channelId, {
    title: 'Custom Request Prepared',
    body: `"${title}" is logged. Tap Email Now to send directly to ${OWNER_EMAIL}.`,
    kind: 'custom',
  });

  res.status(201).json({
    request: record,
    ownerEmail: OWNER_EMAIL,
  });
});

app.get('/api/custom-requests', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const mine = customRequests.filter((r) => r.userId === user.id);
  res.json({ requests: mine });
});

// Send a test push notification to the active browser channel
app.post('/api/notifications/test', (req, res) => {
  const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId.trim() : '';
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(channelId)) {
    res.status(400).json({ error: 'Invalid notification channel.' });
    return;
  }
  pushNotification(channelId, {
    title: 'Forge Push Connected',
    body: 'Real-time alerts are live. Emo will notify you when creations finish.',
    kind: 'emo',
  });
  res.json({ ok: true });
});

async function startServer() {
  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndex));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  if (isProd && !fs.existsSync(distIndex)) {
    console.warn('dist/index.html not found. Run npm run build first.');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Forge server listening on http://localhost:${PORT} (mode: ${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Forge server:', err);
  process.exit(1);
});
