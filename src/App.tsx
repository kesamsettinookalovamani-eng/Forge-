/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Box,
  Check,
  Code2,
  Copy,
  Cpu,
  Gamepad2,
  Image as ImageIcon,
  LayoutGrid,
  Library,
  Mail,
  Music,
  Palette,
  ShieldCheck,
  Smile,
  UserCircle2,
  Waves,
  Zap,
} from 'lucide-react';
import {
  ASSETS,
  FREE_IOT_OFFERINGS,
  NATURE_REALMS,
  OWNER_EMAIL,
  STUDIO_BRAND,
} from './lib/assets';
import {
  ACCENT_THEMES,
  getCreatorReply,
  getInitials,
  isCreatorQuestion,
  resolveAccentTheme,
  resolveRealmId,
  sanitizeAvatarUrl,
  shouldAutoSkipSplash,
} from './lib/forgeLogic';
import { googleSignIn, googleSignOut } from './lib/googleAuth';
import { LiveOceanBackground } from './components/LiveOceanBackground';
import { EmoFace } from './components/EmoFace';
import { SplashAndLoader } from './components/SplashAndLoader';
import { NotificationCenter } from './components/NotificationCenter';
import { AuthModal } from './components/AuthModal';
import { EmoMascotStudio } from './components/EmoMascotStudio';
import { CustomisationView } from './components/CustomisationView';
import { AccountView } from './components/AccountView';
import { RoboticsStudio } from './components/RoboticsStudio';
import { AppFooter } from './components/AppFooter';
import type {
  AccentThemeId,
  AuthUser,
  CustomRequestRecord,
  EmoMessage,
  EmoMood,
  PushNotificationItem,
  RealmId,
  StudioTab,
} from './types/forge';

const STORAGE_REQUESTS_KEY = 'forge_custom_requests_v1';
const STORAGE_PREFS_KEY = 'forge_personalization_v1';

interface PersonalizationPrefs {
  realmId: RealmId;
  accentId: AccentThemeId;
  customAvatar: string | null;
  customDisplayName: string | null;
}

function loadPrefs(): PersonalizationPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) {
      return { realmId: 'coral', accentId: 'ocean', customAvatar: null, customDisplayName: null };
    }
    const parsed = JSON.parse(raw) as Partial<PersonalizationPrefs>;
    return {
      realmId: resolveRealmId(parsed.realmId),
      accentId: resolveAccentTheme(parsed.accentId).id,
      customAvatar: sanitizeAvatarUrl(parsed.customAvatar),
      customDisplayName:
        typeof parsed.customDisplayName === 'string' && parsed.customDisplayName.trim()
          ? parsed.customDisplayName.trim().slice(0, 48)
          : null,
    };
  } catch {
    return { realmId: 'coral', accentId: 'ocean', customAvatar: null, customDisplayName: null };
  }
}

function getOrCreateChannelId(): string {
  const existing = window.sessionStorage.getItem('forge_push_channel');
  if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
  const fresh = `ch_${crypto.randomUUID().replace(/-/g, '')}`;
  window.sessionStorage.setItem('forge_push_channel', fresh);
  return fresh;
}

const STUDIO_NAV: Array<{
  id: StudioTab;
  label: string;
  description: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'overview', label: 'Overview', description: 'IoT hub & services', icon: LayoutGrid },
  { id: 'controller', label: 'Controller', description: 'Bluetooth & canvas', icon: Gamepad2 },
  { id: 'customise', label: 'Customisation', description: 'Services & STL files', icon: Mail },
  { id: 'emo', label: 'Emo AI', description: 'Mascot companion', icon: Smile },
  { id: 'account', label: 'Account', description: 'Themes, realms & auth', icon: UserCircle2 },
];

const OFFERING_ICONS: Record<string, typeof Cpu> = {
  stl: Box,
  circuits: Cpu,
  firmware: Code2,
  libraries: Library,
  images: ImageIcon,
  songs: Music,
  bundles: Zap,
};

export default function App() {
  const [showSplash, setShowSplash] = useState(
    () => typeof window !== 'undefined' ? !shouldAutoSkipSplash(window.location.search) : true
  );
  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const [bubblesEnabled, setBubblesEnabled] = useState(true);
  const [copiedOwnerEmail, setCopiedOwnerEmail] = useState(false);

  // Personalization (persisted in localStorage)
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [realmId, setRealmId] = useState<RealmId>(initialPrefs.realmId);
  const [accentId, setAccentId] = useState<AccentThemeId>(initialPrefs.accentId);
  const [customAvatar, setCustomAvatar] = useState<string | null>(initialPrefs.customAvatar);
  const [customDisplayName, setCustomDisplayName] = useState<string | null>(
    initialPrefs.customDisplayName
  );

  // Apply dynamic interface accent theme CSS variables
  const activeAccent = useMemo(() => resolveAccentTheme(accentId), [accentId]);
  const activeRealm = useMemo(
    () => NATURE_REALMS.find((r) => r.id === realmId) ?? NATURE_REALMS[0],
    [realmId]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', activeAccent.primary);
    root.style.setProperty('--accent-hover', activeAccent.hover);
    root.style.setProperty('--accent-bright', activeAccent.bright);
    root.style.setProperty('--accent-soft', activeAccent.soft);
    root.style.setProperty('--accent-soft-border', activeAccent.softBorder);
    root.style.setProperty('--accent-text', activeAccent.text);
    root.style.setProperty('--accent-rgb', activeAccent.rgb);
  }, [activeAccent]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_PREFS_KEY,
        JSON.stringify({ realmId, accentId, customAvatar, customDisplayName })
      );
    } catch {
      // storage quota guard
    }
  }, [realmId, accentId, customAvatar, customDisplayName]);

  // Auth held in React memory only for session security
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMethod, setAuthModalMethod] = useState<'email' | 'phone'>('email');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const effectiveDisplayName = customDisplayName || user?.displayName || 'Maker';
  const effectiveAvatar =
    customAvatar || sanitizeAvatarUrl(user?.photoUrl) || null;

  // Push notifications via SSE + Browser Notification API
  const channelId = useMemo(() => getOrCreateChannelId(), []);
  const [notifications, setNotifications] = useState<PushNotificationItem[]>([]);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [toastItem, setToastItem] = useState<PushNotificationItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  // Emo mascot state
  const [emoMood, setEmoMood] = useState<EmoMood>('happy');
  const [emoLoading, setEmoLoading] = useState(false);
  const [emoMessages, setEmoMessages] = useState<EmoMessage[]>([
    {
      id: 'emo-welcome',
      role: 'emo',
      text: `Hi! I'm Emo inside Forge by ${STUDIO_BRAND}. Ask me literally anything — science, math, coding, writing, everyday questions, Arduino & ESP32 projects, or who created me!`,
      mood: 'happy',
      createdAt: new Date().toISOString(),
    },
  ]);

  const [savedRequests, setSavedRequests] = useState<CustomRequestRecord[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_REQUESTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const pushToast = useCallback((item: PushNotificationItem) => {
    setToastItem(item);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastItem(null);
    }, 8000);
  }, []);

  // Connect to live SSE push notification stream
  useEffect(() => {
    const source = new EventSource(
      `/api/notifications/stream?channelId=${encodeURIComponent(channelId)}`
    );

    const onNotification = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        const item: PushNotificationItem = {
          id: data.id || crypto.randomUUID(),
          title: data.title || 'Forge Alert',
          body: data.body || '',
          kind: data.kind || 'info',
          code: data.code,
          createdAt: data.createdAt || new Date().toISOString(),
          read: false,
        };
        setNotifications((prev) => [item, ...prev].slice(0, 30));
        pushToast(item);

        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(item.title, {
              body: item.body,
              icon: ASSETS.emoAvatar,
            });
          } catch {
            // ignore OS notification error in sandboxed iframes
          }
        }
      } catch {
        // ignore malformed payload
      }
    };

    source.addEventListener('notification', onNotification);
    return () => {
      source.removeEventListener('notification', onNotification);
      source.close();
    };
  }, [channelId, pushToast]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_REQUESTS_KEY,
        JSON.stringify(savedRequests.slice(0, 20))
      );
    } catch {
      // storage quota guard
    }
  }, [savedRequests]);

  const handleRequestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // permission blocked
    }
  };

  const handleSendTestPush = async () => {
    try {
      await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId }),
      });
    } catch {
      // ignore network error
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(OWNER_EMAIL);
      setCopiedOwnerEmail(true);
      window.setTimeout(() => setCopiedOwnerEmail(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleOpenAuth = (method: 'email' | 'phone' = 'email') => {
    setAuthModalMethod(method);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (token: string, authedUser: AuthUser) => {
    setAuthToken(token);
    setUser(authedUser);
    setEmoMood('celebrating');
    window.setTimeout(() => setEmoMood('happy'), 3500);
  };

  const handleGoogleSignIn = async () => {
    setGoogleError('');
    setGoogleLoading(true);
    try {
      const { accessToken } = await googleSignIn();
      const res = await fetch('/api/auth/google-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ channelId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not verify Google sign-in.');
      handleAuthenticated(data.token, data.user);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setGoogleError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else {
        setGoogleError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignOut = () => {
    void googleSignOut();
    setAuthToken(null);
    setUser(null);
    setGoogleError('');
    setEmoMood('curious');
  };

  const handleSendEmo = async (text: string) => {
    const userMsg: EmoMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...emoMessages, userMsg];
    setEmoMessages(nextHistory);
    setEmoLoading(true);
    setEmoMood('thinking');

    // Deterministic creator reply guarantee (fast + works offline or without API key)
    if (isCreatorQuestion(text)) {
      const creatorResp = getCreatorReply();
      window.setTimeout(() => {
        setEmoMood(creatorResp.mood);
        setEmoMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'emo',
            text: creatorResp.reply,
            mood: creatorResp.mood,
            createdAt: new Date().toISOString(),
          },
        ]);
        setEmoLoading(false);
      }, 220);
      return;
    }

    try {
      const res = await fetch('/api/emo/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Emo had trouble responding.');
      const mood: EmoMood = data.mood || 'happy';
      setEmoMood(mood);
      setEmoMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'emo',
          text: data.reply,
          mood,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setEmoMood('curious');
      setEmoMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'emo',
          text:
            err instanceof Error
              ? err.message
              : 'Sorry, I could not reach Forge right now. Please try again.',
          mood: 'curious',
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setEmoLoading(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen text-[#0F172A] relative" data-realm={realmId} data-accent={accentId}>
      {/* Live Photorealistic Nature Realm Backdrop (Default: Coral Sea WebGL) */}
      <LiveOceanBackground enabled={bubblesEnabled} realmId={realmId} />

      {/* Celebratory Splash Screen + Loading Screen */}
      {showSplash && <SplashAndLoader onComplete={() => setShowSplash(false)} />}

      {/* Notification Toast & Drawer */}
      <NotificationCenter
        items={notifications}
        open={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
        browserPermission={browserPermission}
        onRequestPermission={handleRequestPushPermission}
        onSendTestPush={handleSendTestPush}
        toastItem={toastItem}
        onDismissToast={() => setToastItem(null)}
      />

      {/* Sign-In Modal (Direct Google login + optional Email/Phone OTP) */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        channelId={channelId}
        authToken={authToken}
        currentUser={user}
        initialMethod={authModalMethod}
        browserPermission={browserPermission}
        onRequestPushPermission={handleRequestPushPermission}
        onAuthenticated={handleAuthenticated}
      />

      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header
        className={`sticky top-0 z-30 ${activeRealm.headerBg} backdrop-blur-lg border-b border-white/15 transition-colors duration-500`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            forge
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/85">
            <button
              type="button"
              onClick={() => setActiveTab('controller')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'controller' ? 'accent-bright-text font-semibold' : ''
              }`}
            >
              Controller
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customise')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'customise' ? 'accent-bright-text font-semibold' : ''
              }`}
            >
              Customisation
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('emo')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'emo' ? 'accent-bright-text font-semibold' : ''
              }`}
            >
              Emo AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'account' ? 'accent-bright-text font-semibold' : ''
              }`}
            >
              Personalize
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNotifDrawerOpen(true);
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
              }}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/25 bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
              aria-label="Open notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full accent-bg-static text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => (user ? setActiveTab('account') : handleOpenAuth('email'))}
              className="inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-xl bg-white text-[#0F172A] text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm h-10"
            >
              {user || effectiveAvatar ? (
                effectiveAvatar ? (
                  <img
                    src={effectiveAvatar}
                    alt={effectiveDisplayName}
                    className="w-6 h-6 rounded-lg object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-lg accent-gradient text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {getInitials(effectiveDisplayName)}
                  </span>
                )
              ) : null}
              <span className="max-w-[120px] truncate">
                {user ? effectiveDisplayName : 'Sign in'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-56 shrink-0 gap-1 lg:sticky lg:top-24 lg:self-start">
          {STUDIO_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer backdrop-blur-md ${
                  active
                    ? 'bg-white/95 accent-text border border-white shadow-md'
                    : 'bg-black/35 text-white hover:bg-black/55 border border-white/15'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight truncate">
                    {item.label}
                  </p>
                  <p className={`text-[11px] truncate ${active ? 'text-[#64748B]' : 'text-white/75'}`}>
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}

          <div className="mt-6 p-4 rounded-2xl bg-black/45 backdrop-blur-md border border-white/20 space-y-3 shadow-lg">
            <div className="flex items-center gap-3">
              <EmoFace mood={emoMood} size="sm" interactive={false} />
              <div>
                <p className="text-xs font-semibold text-white">Emo AI</p>
                <p className="text-[11px] text-white/75">Ask anything</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('emo')}
              className="w-full py-2 rounded-xl accent-bg text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Chat with Emo
            </button>
          </div>
        </aside>

        {/* Active View */}
        <main className="flex-1 min-w-0">
          {/* Mobile horizontal studio switcher */}
          <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-4 -mx-1 px-1">
            {STUDIO_NAV.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'accent-bg-static text-white'
                      : 'bg-white text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-8">
              {/* 1. Hero Split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 bg-white/92 backdrop-blur-md border border-white/75 rounded-3xl p-7 sm:p-9 flex flex-col justify-between shadow-xl">
                  <div>
                    <p className="text-xs font-semibold accent-text">
                      Forge · Made by {STUDIO_BRAND}
                    </p>
                    <h1 className="mt-3 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.08]">
                      Wireless command panels for every IoT project.
                    </h1>
                    <p className="mt-4 text-sm sm:text-base text-[#334155] leading-relaxed max-w-xl">
                      Connect directly to your Bluetooth module, drag custom buttons onto a blank canvas, name them, edit the exact commands sent to your device — built free by {STUDIO_BRAND}.
                    </p>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('controller')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl accent-bg text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Gamepad2 className="w-4 h-4" />
                      Open Bluetooth Panel
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('customise')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Mail className="w-4 h-4 accent-text" />
                      Custom IoT Services
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 relative rounded-3xl overflow-hidden border border-white/30 min-h-[280px] bg-black/40 backdrop-blur-sm shadow-xl flex flex-col items-center justify-center p-8 text-center">
                  <div className="animate-float-gentle">
                    <EmoFace mood={emoMood} size="xl" interactive />
                  </div>
                  <p className="mt-4 font-display text-xl font-semibold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                    Emo is ready to build
                  </p>
                  <p className="mt-1 text-xs text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
                    Tap Emo for live expressions · Bluetooth Canvas · STL &amp; Firmware
                  </p>
                </div>
              </section>

              {/* 2. Customisation & Free Services by Akash */}
              <section className="bg-white/94 backdrop-blur-md border border-white/75 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-5">
                  <div className="max-w-2xl">
                    <p className="text-xs font-semibold accent-text">
                      No Paid Plans · Custom Services by {STUDIO_BRAND}
                    </p>
                    <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight">
                      Mail me for 3D STL files, circuit connections, images, songs, firmware, libraries &amp; code files.
                    </h2>
                    <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                      Forge has no paid plans. Anything custom depends only on the service you ask for — just email{' '}
                      <a
                        href={`mailto:${OWNER_EMAIL}`}
                        className="font-mono text-xs sm:text-sm font-semibold accent-text hover:underline break-all"
                      >
                        {OWNER_EMAIL}
                      </a>
                      .
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                    >
                      {copiedOwnerEmail ? (
                        <>
                          <Check className="w-3.5 h-3.5 accent-text" /> Copied email
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy email
                        </>
                      )}
                    </button>
                    <a
                      href={`mailto:${OWNER_EMAIL}?subject=${encodeURIComponent('[Forge IoT] Custom Service Request')}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl accent-bg text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Email Akash
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveTab('customise')}
                      className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                    >
                      Browse services
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Clean 6-item IoT Offerings Grid (unboxed visual rhythm, zero nested card clutter) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
                  {FREE_IOT_OFFERINGS.map((item) => {
                    const Icon = OFFERING_ICONS[item.id] ?? Cpu;
                    return (
                      <div key={item.id} className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-[#0F172A]">
                            {item.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#475569] leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 3. Make Forge Yours — Realms of Nature & Interface Colors Preview */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                      Realms of nature &amp; live colors
                    </h2>
                    <p className="text-xs text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
                      Default Coral Sea reef plus 5 living nature realms — personalize your photo, backdrop, and accent color anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('account')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:underline cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)] whitespace-nowrap"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    Customize profile &amp; theme
                  </button>
                </div>

                {/* Live Realm Cards Strip */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                  {NATURE_REALMS.map((realm) => {
                    const active = realmId === realm.id;
                    return (
                      <button
                        key={realm.id}
                        type="button"
                        onClick={() => setRealmId(realm.id)}
                        className={`group relative h-28 rounded-2xl overflow-hidden text-left border-2 transition-all cursor-pointer shadow-lg ${
                          active
                            ? 'accent-border ring-2 accent-ring scale-[1.02]'
                            : 'border-white/25 hover:border-white/75'
                        }`}
                        style={{ background: realm.fallbackBg }}
                      >
                        <img
                          src={realm.image}
                          alt={realm.name}
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                        <div className="relative z-10 h-full p-3 flex flex-col justify-between">
                          <div className="flex justify-end">
                            {active && (
                              <span className="w-5 h-5 rounded-md accent-bg-static text-white flex items-center justify-center shadow">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="font-display text-xs font-bold text-white leading-tight truncate">
                            {realm.name}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Interface Color Bar */}
                <div className="bg-white/92 backdrop-blur-md border border-white/70 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-md">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                    <Waves className="w-4 h-4 accent-text" />
                    <span>Interface color:</span>
                    <span className="accent-text">{activeAccent.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_THEMES.map((theme) => {
                      const active = accentId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setAccentId(theme.id)}
                          aria-label={`Set interface color to ${theme.name}`}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform cursor-pointer border-2 ${
                            active ? 'border-[#0F172A] scale-110 shadow-sm' : 'border-white hover:scale-105'
                          }`}
                          style={{ backgroundColor: theme.primary }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 4. Core Workspace & Why Forge */}
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    id: 'controller' as StudioTab,
                    title: 'Bluetooth Drag-and-Drop Canvas',
                    desc: 'Tap Connect to scan nearby Bluetooth modules, then drag buttons onto a blank canvas, name them, and edit each transmitted command from the top Edit button.',
                    cta: 'Open controller',
                    icon: Gamepad2,
                  },
                  {
                    id: 'emo' as StudioTab,
                    title: 'Emo AI Companion',
                    desc: 'Ask Emo any question on any topic — science, math, coding, ideas, or IoT wiring — with expressive robot eyes.',
                    cta: 'Chat with Emo',
                    icon: Smile,
                  },
                  {
                    id: 'account' as StudioTab,
                    title: 'Personalize & Sign In',
                    desc: 'Upload your Forge profile photo, switch nature realms and colors, and sign in directly with Google — no verification code needed.',
                    cta: 'Open settings',
                    icon: ShieldCheck,
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setActiveTab(card.id)}
                      className="text-left bg-white/95 border border-[#E2E8F0] hover:border-[#94A3B8] rounded-2xl p-6 transition-all cursor-pointer group flex flex-col justify-between shadow-md"
                    >
                      <div>
                        <div className="w-10 h-10 rounded-xl accent-soft-bg accent-text flex items-center justify-center mb-4">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                          {card.title}
                        </h3>
                        <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                          {card.desc}
                        </p>
                      </div>
                      <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold accent-text group-hover:translate-x-0.5 transition-transform">
                        {card.cta} <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </section>
            </div>
          )}

          {activeTab === 'controller' && (
            <RoboticsStudio onEmoReact={setEmoMood} />
          )}

          {activeTab === 'emo' && (
            <EmoMascotStudio
              messages={emoMessages}
              mood={emoMood}
              loading={emoLoading}
              onSendMessage={handleSendEmo}
            />
          )}

          {activeTab === 'customise' && (
            <CustomisationView
              channelId={channelId}
              authToken={authToken}
              currentUser={user}
              savedRequests={savedRequests}
              onRequestSubmitted={(req) => setSavedRequests((prev) => [req, ...prev])}
            />
          )}

          {activeTab === 'account' && (
            <AccountView
              user={user}
              displayName={effectiveDisplayName}
              effectiveAvatar={effectiveAvatar}
              customAvatar={customAvatar}
              realmId={realmId}
              accentId={accentId}
              browserPermission={browserPermission}
              bubblesEnabled={bubblesEnabled}
              googleLoading={googleLoading}
              googleError={googleError}
              onChangeDisplayName={(name) => setCustomDisplayName(name)}
              onChangeAvatar={(url) => setCustomAvatar(url)}
              onChangeRealm={(id) => setRealmId(id)}
              onChangeAccent={(id) => setAccentId(id)}
              onToggleBubbles={() => setBubblesEnabled((v) => !v)}
              onReplaySplash={() => setShowSplash(true)}
              onOpenAuth={handleOpenAuth}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onRequestPushPermission={handleRequestPushPermission}
              onSendTestPush={handleSendTestPush}
            />
          )}

          {/* Global Footer: Forge made by Akash Solutions + Our Other App (Lumina Skillverse) */}
          <AppFooter
            onOpenCustomise={() => setActiveTab('customise')}
            onOpenAccount={() => setActiveTab('account')}
          />
        </main>
      </div>

      {/* Floating Emo Quick Button */}
      {activeTab !== 'emo' && (
        <button
          type="button"
          onClick={() => setActiveTab('emo')}
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-2xl bg-black/80 backdrop-blur-md border border-white/25 shadow-2xl hover:bg-black/95 transition-all cursor-pointer animate-float-gentle"
          aria-label="Open Emo mascot AI"
        >
          <EmoFace mood={emoMood} size="sm" interactive={false} />
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            Ask Emo
          </span>
        </button>
      )}
    </div>
  );
}
