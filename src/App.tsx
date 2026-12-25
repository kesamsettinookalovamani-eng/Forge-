/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Gamepad2,
  LayoutGrid,
  Mail,
  ShieldCheck,
  Smile,
} from 'lucide-react';
import { ASSETS, OWNER_EMAIL } from './lib/assets';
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
import type {
  AuthUser,
  CustomRequestRecord,
  EmoMessage,
  EmoMood,
  PushNotificationItem,
  StudioTab,
} from './types/forge';

const STORAGE_REQUESTS_KEY = 'forge_custom_requests_v1';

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
  { id: 'overview', label: 'Overview', description: 'Control hub', icon: LayoutGrid },
  { id: 'controller', label: 'Controller', description: 'HC-05 & ESP Wi-Fi', icon: Gamepad2 },
  { id: 'customise', label: 'Customisation', description: 'Plans & email', icon: Mail },
  { id: 'emo', label: 'Emo AI', description: 'Mascot companion', icon: Smile },
  { id: 'account', label: 'Verification', description: 'Auth & push', icon: ShieldCheck },
];

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const [bubblesEnabled, setBubblesEnabled] = useState(true);

  // Auth held in React memory only for session security
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMethod, setAuthModalMethod] = useState<'email' | 'phone'>('email');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState('');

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
      text: "Hi! I'm Emo, your Forge robotics companion. Ask me about Arduino HC-05 Bluetooth wiring, ESP32/ESP8266 Wi-Fi commands, button layouts, or custom plans.",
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

        // Bridge to native browser push notification if granted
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
    <div className="min-h-screen bg-[#04243D] text-[#0F172A] relative">
      {/* Live Photorealistic Coral Reef Ocean Background */}
      <LiveOceanBackground enabled={bubblesEnabled} />

      {/* Celebratory Splash Screen of 🎉 + Loading Screen */}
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

      {/* Real-time Email & Phone Verification Modal */}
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
      <header className="sticky top-0 z-30 bg-[#041E32]/65 backdrop-blur-lg border-b border-white/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            forge
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-sky-100/90">
            <button
              type="button"
              onClick={() => setActiveTab('controller')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'controller' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Controller
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customise')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'customise' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Customisation
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('emo')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'emo' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Emo AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'account' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Verification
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
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#38BDF8] text-[#041E32] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => (user ? setActiveTab('account') : handleOpenAuth('email'))}
              className="px-4 py-2 rounded-xl bg-white text-[#0F172A] text-xs sm:text-sm font-semibold hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {user ? user.displayName : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-56 shrink-0 gap-1">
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
                    ? 'bg-white/95 text-[#0284C7] border border-white shadow-md'
                    : 'bg-[#041E32]/40 text-white hover:bg-[#041E32]/65 border border-white/15'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight truncate">
                    {item.label}
                  </p>
                  <p className={`text-[11px] truncate ${active ? 'text-[#64748B]' : 'text-sky-100/75'}`}>
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}

          <div className="mt-6 p-4 rounded-2xl bg-[#041E32]/55 backdrop-blur-md border border-white/20 space-y-3 shadow-lg">
            <div className="flex items-center gap-3">
              <EmoFace mood={emoMood} size="sm" interactive={false} />
              <div>
                <p className="text-xs font-semibold text-white">Emo AI</p>
                <p className="text-[11px] text-sky-200/80">Live robot eyes</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('emo')}
              className="w-full py-2 rounded-xl bg-[#0EA5E9] text-white text-xs font-semibold hover:bg-[#0284C7] transition-colors cursor-pointer"
            >
              Chat with Emo
            </button>
          </div>
        </aside>

        {/* Active View */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-8">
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
                      ? 'bg-[#0284C7] text-white'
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
              {/* Hero Split */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-6 bg-white/90 backdrop-blur-md border border-white/70 rounded-3xl p-7 sm:p-9 flex flex-col justify-between shadow-xl">
                  <div>
                    <p className="text-xs font-semibold text-[#0284C7]">
                      STEM &amp; Robotics Command Panel
                    </p>
                    <h1 className="mt-3 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] leading-[1.08]">
                      Build wireless controls for every robot &amp; project.
                    </h1>
                    <p className="mt-4 text-sm sm:text-base text-[#334155] leading-relaxed max-w-lg">
                      Connect Arduino (HC-05 Bluetooth) or ESP32/ESP8266 (Wi-Fi), design Blynk-style buttons with custom outgoing messages, save multiple projects, and create with Emo.
                    </p>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('controller')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0284C7] text-white text-sm font-semibold hover:bg-[#0369A1] transition-colors cursor-pointer"
                    >
                      <Gamepad2 className="w-4 h-4" />
                      Open Command Panel
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => (user ? setActiveTab('account') : handleOpenAuth('phone'))}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                      {user ? 'Manage verification' : 'Verify email & phone'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-white/30 min-h-[280px] bg-[#041E32]/45 backdrop-blur-sm shadow-xl flex flex-col items-center justify-center p-8 text-center">
                  <div className="animate-float-gentle">
                    <EmoFace mood={emoMood} size="xl" interactive />
                  </div>
                  <p className="mt-4 font-display text-xl font-semibold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                    Emo is ready to help
                  </p>
                  <p className="mt-1 text-xs text-sky-100/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]">
                    Tap Emo for live expressions · Arduino HC-05 · ESP Wi-Fi
                  </p>
                </div>
              </section>

              {/* Main Workspace Cards */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
                    Core workspace
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customise')}
                    className="text-xs font-semibold text-[#BAE6FD] hover:text-white hover:underline cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]"
                  >
                    Need a custom build or plan?
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      id: 'controller' as StudioTab,
                      title: 'Command Panel',
                      desc: 'Connect Arduino HC-05 Bluetooth or ESP Wi-Fi, add buttons & D-Pads, edit each outgoing message, and save per project.',
                      cta: 'Open controller',
                      icon: Gamepad2,
                    },
                    {
                      id: 'customise' as StudioTab,
                      title: 'Customisation Plans',
                      desc: `Contact ${OWNER_EMAIL} directly for custom songs, videos, firmware & project bundles.`,
                      cta: 'View plans',
                      icon: Mail,
                    },
                    {
                      id: 'emo' as StudioTab,
                      title: 'Emo AI Companion',
                      desc: 'Chat with Emo for wiring tips, button command ideas, and live interactive robot eye expressions.',
                      cta: 'Chat with Emo',
                      icon: Smile,
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setActiveTab(card.id)}
                        className="text-left bg-white/95 border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-6 transition-colors cursor-pointer group flex flex-col justify-between shadow-sm"
                      >
                        <div>
                          <div className="w-10 h-10 rounded-xl bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center mb-4">
                            <Icon className="w-5 h-5" />
                          </div>
                          <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                            {card.title}
                          </h3>
                          <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                            {card.desc}
                          </p>
                        </div>
                        <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] group-hover:translate-x-0.5 transition-transform">
                          {card.cta} <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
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
              browserPermission={browserPermission}
              bubblesEnabled={bubblesEnabled}
              googleLoading={googleLoading}
              googleError={googleError}
              onToggleBubbles={() => setBubblesEnabled((v) => !v)}
              onReplaySplash={() => setShowSplash(true)}
              onOpenAuth={handleOpenAuth}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onRequestPushPermission={handleRequestPushPermission}
              onSendTestPush={handleSendTestPush}
            />
          )}
        </main>
      </div>

      {/* Floating Emo Quick Button */}
      {activeTab !== 'emo' && (
        <button
          type="button"
          onClick={() => setActiveTab('emo')}
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-2xl bg-[#041E32]/85 backdrop-blur-md border border-[#38BDF8]/40 shadow-2xl hover:bg-[#041E32] transition-all cursor-pointer animate-float-gentle"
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
