export type RealmId = 'coral' | 'forest' | 'aurora' | 'sakura' | 'canyon' | 'lagoon';
export type AccentThemeId = 'ocean' | 'teal' | 'forest' | 'amber' | 'rose' | 'indigo';

export const OWNER_EMAIL = 'kesamsettinookalovamani@gmail.com';
export const STUDIO_BRAND = 'Akash Solutions';
export const CREATOR_NAME = 'K Jagan Akash';
export const CREATOR_REPLY = 'I was created by K Jagan Akash.';
export const OTHER_APP_NAME = 'Lumina Skillverse';
export const OTHER_APP_HOST = 'Lumina-skillverse.base44.app';
export const OTHER_APP_URL = 'https://lumina-skillverse.base44.app';

export interface AccentTheme {
  id: AccentThemeId;
  name: string;
  tagline: string;
  primary: string;
  hover: string;
  bright: string;
  soft: string;
  softBorder: string;
  text: string;
  rgb: string;
}

export const ACCENT_THEMES: AccentTheme[] = [
  {
    id: 'ocean',
    name: 'Ocean Blue',
    tagline: 'Crisp default reef palette',
    primary: '#0284C7',
    hover: '#0369A1',
    bright: '#38BDF8',
    soft: '#E0F2FE',
    softBorder: '#BAE6FD',
    text: '#0369A1',
    rgb: '2, 132, 199',
  },
  {
    id: 'teal',
    name: 'Emerald Teal',
    tagline: 'Calm seafoam & lagoon',
    primary: '#0D9488',
    hover: '#0F766E',
    bright: '#2DD4BF',
    soft: '#CCFBF1',
    softBorder: '#99F6E4',
    text: '#0F766E',
    rgb: '13, 148, 136',
  },
  {
    id: 'forest',
    name: 'Forest Green',
    tagline: 'Fresh mossy canopy',
    primary: '#059669',
    hover: '#047857',
    bright: '#34D399',
    soft: '#D1FAE5',
    softBorder: '#A7F3D0',
    text: '#047857',
    rgb: '5, 150, 105',
  },
  {
    id: 'amber',
    name: 'Sunset Amber',
    tagline: 'Warm canyon golden hour',
    primary: '#D97706',
    hover: '#B45309',
    bright: '#FBBF24',
    soft: '#FEF3C7',
    softBorder: '#FDE68A',
    text: '#B45309',
    rgb: '217, 119, 6',
  },
  {
    id: 'rose',
    name: 'Sakura Rose',
    tagline: 'Vibrant cherry blossom',
    primary: '#E11D48',
    hover: '#BE123C',
    bright: '#FB7185',
    soft: '#FFE4E6',
    softBorder: '#FECDD3',
    text: '#BE123C',
    rgb: '225, 29, 72',
  },
  {
    id: 'indigo',
    name: 'Indigo Dusk',
    tagline: 'Starlight twilight hue',
    primary: '#4F46E5',
    hover: '#4338CA',
    bright: '#818CF8',
    soft: '#E0E7FF',
    softBorder: '#C7D2FE',
    text: '#4338CA',
    rgb: '79, 70, 229',
  },
];

const VALID_REALMS = new Set<RealmId>(['coral', 'forest', 'aurora', 'sakura', 'canyon', 'lagoon']);

export function resolveAccentTheme(id?: string | null): AccentTheme {
  const found = ACCENT_THEMES.find((t) => t.id === id);
  return found ?? ACCENT_THEMES[0];
}

export function resolveRealmId(id?: string | null): RealmId {
  if (id && VALID_REALMS.has(id as RealmId)) {
    return id as RealmId;
  }
  return 'coral';
}

const CREATOR_PATTERNS: RegExp[] = [
  /\bwho\s+(?:is|'s|was)\s+(?:your|emo'?s?)\s+(?:creator|maker|developer|author|founder|builder|inventor|owner|dad|father|parent|boss|programmer)\b/i,
  /\bwho\s+(?:created|made|built|invented|designed|coded|programmed|developed|owns)\s+(?:you|emo)\b/i,
  /\b(?:your|emo'?s?)\s+(?:creator|maker|developer|author|builder|inventor)\s*(?:\?|is\s+who|name)?$/i,
  /\bwho\s+(?:is|are)\s+behind\s+(?:you|emo)\b/i,
  /\bwho\s+made\s+forge\b/i,
  /\bwho\s+created\s+forge\b/i,
  /\bwho\s+built\s+forge\b/i,
  /\btell\s+me\s+(?:about\s+)?(?:your|emo'?s?)\s+creator\b/i,
];

export function isCreatorQuestion(text: string): boolean {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return false;
  return CREATOR_PATTERNS.some((re) => re.test(cleaned));
}

export function getCreatorReply(): { reply: string; mood: 'celebrating' } {
  return {
    reply: CREATOR_REPLY,
    mood: 'celebrating',
  };
}

export function getInitials(name?: string | null): string {
  const cleaned = (name ?? '').trim();
  if (!cleaned) return 'F';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sanitizeAvatarUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 650_000 ? trimmed : null;
  }
  if (trimmed.startsWith('/src/assets/images/') && /\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function shouldAutoSkipSplash(search: string): boolean {
  try {
    const params = new URLSearchParams(search);
    return params.get('autostart') === '1' || params.get('skipSplash') === '1';
  } catch {
    return false;
  }
}

export function safeMailtoHref(params: {
  serviceType: string;
  title?: string;
  brief?: string;
  timeline?: string;
  contactEmail?: string;
  contactPhone?: string;
  planName?: string;
}): string {
  const subject = `[Forge IoT] ${params.serviceType} — ${params.title || 'Custom Request'}`;
  const body = [
    `Hello Akash (${STUDIO_BRAND}),`,
    ``,
    `I would like to request an IoT service (pricing based on service scope, no paid plans):`,
    `- Service Needed: ${params.serviceType}`,
    `- Project Title: ${params.title || 'TBD'}`,
    `- Target Timeline: ${params.timeline || 'Flexible'}`,
    `- My Email: ${params.contactEmail || 'Not provided'}`,
    params.contactPhone ? `- My Phone: ${params.contactPhone}` : null,
    ``,
    `Project Brief (STL files, circuit connections, firmware, libraries, code files, images, songs):`,
    params.brief || '(Describe your Arduino/ESP board, components, STL dimensions, or files you need.)',
    ``,
    `Sent via Forge — made by ${STUDIO_BRAND}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return `mailto:${OWNER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export type EmoMoodType = 'happy' | 'thinking' | 'celebrating' | 'curious';

export function inferEmoMood(replyText: string, userText: string = ''): EmoMoodType {
  const combined = `${userText} ${replyText}`.toLowerCase();
  if (isCreatorQuestion(userText) || /\b(congrats|awesome|amazing|yay|hooray|celebrate|great job|well done)\b/.test(combined)) {
    return 'celebrating';
  }
  if (/\b(why|how|what if|interesting|wonder|curious|discover)\b/.test(userText.toLowerCase()) || replyText.trim().endsWith('?')) {
    return 'curious';
  }
  if (/\b(step 1|algorithm|equation|proof|code|debug|calculate|because|formula|```)\b/.test(replyText.toLowerCase())) {
    return 'thinking';
  }
  return 'happy';
}

export interface BluetoothErrorInfo {
  message: string;
  needsNewTab: boolean;
  suggestSerial: boolean;
}

export function formatBluetoothError(
  err: unknown,
  opts: { isEmbedded?: boolean; serialSupported?: boolean } = {}
): BluetoothErrorInfo {
  const rawName =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : '';
  const rawMsg =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const lower = `${rawName} ${rawMsg}`.toLowerCase();

  if (
    rawName === 'SecurityError' ||
    lower.includes('permissions policy') ||
    lower.includes('disallowed by') ||
    lower.includes('bluetooth-le')
  ) {
    return {
      message:
        'Bluetooth is blocked inside this preview frame by browser security. Open Forge in a standalone Chrome or Edge tab to scan and connect real Bluetooth devices.',
      needsNewTab: true,
      suggestSerial: Boolean(opts.serialSupported),
    };
  }

  if (lower.includes('cancelled') || lower.includes('canceled') || rawName === 'NotFoundError') {
    return {
      message:
        'No Bluetooth device was selected. Make sure Bluetooth is turned on, your module is powered and not connected to another app, then tap Connect again.',
      needsNewTab: false,
      suggestSerial: Boolean(opts.serialSupported),
    };
  }

  if (rawName === 'NotSupportedError' || lower.includes('not supported') || lower.includes('unavailable')) {
    return {
      message:
        'This browser does not expose Web Bluetooth directly (use Chrome or Edge on Android/Windows/macOS/Linux, or Bluefy on iOS).',
      needsNewTab: Boolean(opts.isEmbedded),
      suggestSerial: Boolean(opts.serialSupported),
    };
  }

  if (rawName === 'NetworkError' || lower.includes('gatt') || lower.includes('disconnected')) {
    return {
      message:
        'Found the device, but the Bluetooth connection dropped. Move closer to the module, make sure it is a BLE module (like HM-10, AT-09, JDY-23, or ESP32 BLE), and tap Connect again.',
      needsNewTab: false,
      suggestSerial: Boolean(opts.serialSupported),
    };
  }

  return {
    message: rawMsg || 'Could not connect to Bluetooth. Turn on Bluetooth and try again.',
    needsNewTab: Boolean(opts.isEmbedded),
    suggestSerial: Boolean(opts.serialSupported),
  };
}
