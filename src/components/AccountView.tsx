import { useRef, useState, type ChangeEvent } from 'react';
import {
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  LogOut,
  Mail,
  Palette,
  Phone,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Waves,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { AVATAR_PRESETS, NATURE_REALMS } from '../lib/assets';
import { ACCENT_THEMES, getInitials, sanitizeAvatarUrl } from '../lib/forgeLogic';
import type { AccentThemeId, AuthUser, RealmId } from '../types/forge';

interface AccountViewProps {
  user: AuthUser | null;
  displayName: string;
  effectiveAvatar: string | null;
  customAvatar: string | null;
  realmId: RealmId;
  accentId: AccentThemeId;
  browserPermission: NotificationPermission | 'unsupported';
  bubblesEnabled: boolean;
  googleLoading?: boolean;
  googleError?: string;
  onChangeDisplayName: (name: string) => void;
  onChangeAvatar: (dataUrl: string | null) => void;
  onChangeRealm: (id: RealmId) => void;
  onChangeAccent: (id: AccentThemeId) => void;
  onToggleBubbles: () => void;
  onReplaySplash: () => void;
  onOpenAuth: (method: 'email' | 'phone') => void;
  onGoogleSignIn?: () => void;
  onSignOut: () => void;
  onRequestPushPermission: () => void;
  onSendTestPush: () => void;
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function AccountView({
  user,
  displayName,
  effectiveAvatar,
  customAvatar,
  realmId,
  accentId,
  browserPermission,
  bubblesEnabled,
  googleLoading = false,
  googleError = '',
  onChangeDisplayName,
  onChangeAvatar,
  onChangeRealm,
  onChangeAccent,
  onToggleBubbles,
  onReplaySplash,
  onOpenAuth,
  onGoogleSignIn,
  onSignOut,
  onRequestPushPermission,
  onSendTestPush,
}: AccountViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameSaved, setNameSaved] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    setAvatarError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      const safe = sanitizeAvatarUrl(dataUrl);
      if (!safe) {
        setAvatarError('Could not save that image. Please try a smaller photo.');
        return;
      }
      onChangeAvatar(safe);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 48);
    if (!cleaned) return;
    onChangeDisplayName(cleaned);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  const googlePhoto = sanitizeAvatarUrl(user?.photoUrl);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            Account &amp; Personalization
          </h2>
          <p className="mt-1 text-sm text-sky-50/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]">
            Customize your profile photo, interface color, nature realm backdrop, and sign-in settings.
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/40 bg-white/95 text-sm font-semibold text-[#0F172A] hover:bg-white cursor-pointer shadow-sm"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        )}
      </div>

      {/* Top Row: Profile Personalization + Account / Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Photo & Identity */}
        <div className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-6 space-y-5 shadow-md">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 accent-text" />
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Profile Photo &amp; Name
            </h3>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="relative shrink-0">
              {effectiveAvatar ? (
                <img
                  src={effectiveAvatar}
                  alt={displayName || 'Forge profile'}
                  className="w-24 h-24 rounded-2xl object-cover border border-[#CBD5E1] shadow-sm"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl accent-gradient text-white font-display text-3xl font-bold flex items-center justify-center shadow-sm">
                  {getInitials(displayName)}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl accent-bg text-white flex items-center justify-center shadow-md cursor-pointer"
                aria-label="Upload profile photo"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelected}
                className="sr-only"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload photo
                </button>
                {customAvatar && (
                  <button
                    type="button"
                    onClick={() => onChangeAvatar(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
              </div>
              <p className="text-xs text-[#64748B]">
                Choose a custom photo, pick a Forge preset below, or use your Google account picture.
              </p>
              {avatarError && (
                <p className="text-xs text-[#DC2626]">{avatarError}</p>
              )}
            </div>
          </div>

          {/* Preset Avatars */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#475569]">Quick avatar presets</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {googlePhoto && (
                <button
                  type="button"
                  onClick={() => onChangeAvatar(null)}
                  className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    !customAvatar
                      ? 'accent-soft-bg accent-border text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#94A3B8]'
                  }`}
                >
                  <img
                    src={googlePhoto}
                    alt="Google profile"
                    className="w-7 h-7 rounded-lg object-cover"
                    referrerPolicy="no-referrer"
                  />
                  Google
                </button>
              )}
              {AVATAR_PRESETS.map((preset) => {
                const selected = effectiveAvatar === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeAvatar(preset.url)}
                    className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      selected
                        ? 'accent-soft-bg accent-border text-[#0F172A]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#94A3B8]'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-7 h-7 rounded-lg object-cover"
                      referrerPolicy="no-referrer"
                    />
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Display Name */}
          <form onSubmit={handleSaveName} className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-end gap-2.5">
            <div className="flex-1 min-w-[180px]">
              <label htmlFor="forge-display-name" className="block text-xs font-medium text-[#475569] mb-1">
                Display name in Forge
              </label>
              <input
                id="forge-display-name"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Your name"
                maxLength={48}
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] accent-focus focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold cursor-pointer h-[38px] whitespace-nowrap"
            >
              {nameSaved ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Saved
                </>
              ) : (
                'Save name'
              )}
            </button>
          </form>
        </div>

        {/* Identity & Direct Google Sign-In */}
        <div className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-6 space-y-5 shadow-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 accent-text" />
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Sign In &amp; Verification
              </h3>
            </div>
            {user && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:bg-[#FEF2F2] hover:text-[#DC2626] hover:border-[#FECACA] cursor-pointer transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            )}
          </div>

          <div className="space-y-3">
            {/* Email row */}
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3 min-w-0">
                <Mail className="w-4 h-4 accent-text shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A]">Email address</p>
                  <p className="text-xs text-[#64748B] truncate">
                    {user?.email || 'Not signed in yet'}
                  </p>
                </div>
              </div>
              {user?.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Signed in
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('email')}
                  className="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Verify email
                </button>
              )}
            </div>

            {/* Phone row */}
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3 min-w-0">
                <Phone className="w-4 h-4 accent-text shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A]">Phone number (optional)</p>
                  <p className="text-xs text-[#64748B] truncate">
                    {user?.phone || 'Not linked yet'}
                  </p>
                </div>
              </div>
              {user?.phoneVerified ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('phone')}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
                >
                  Verify phone
                </button>
              )}
            </div>
          </div>

          {onGoogleSignIn && (!user || !user.emailVerified) && (
            <div className="space-y-2 pt-1">
              <GoogleSignInButton
                onClick={onGoogleSignIn}
                loading={googleLoading}
                label={user ? 'Sign in directly with Google' : 'Continue with Google'}
              />
              <p className="text-[11px] text-[#64748B]">
                Select your Google account and confirm to log in directly — no verification code required.
              </p>
              {googleError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                  {googleError}
                </p>
              )}
            </div>
          )}

          {user && (
            <p className="text-xs text-[#475569] leading-relaxed">
              Signed in as <span className="font-semibold text-[#0F172A]">{user.displayName}</span>
              {user.email ? ` (${user.email})` : ''}. Use Sign out anytime to switch accounts.
            </p>
          )}
        </div>
      </div>

      {/* Interface Accent Color Picker */}
      <section className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-6 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 accent-text" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Interface Color
              </h3>
              <p className="text-xs text-[#64748B]">
                Switch buttons, highlights, active menus, and glows across Forge instantly.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold accent-text">
            {ACCENT_THEMES.find((t) => t.id === accentId)?.name || 'Ocean Blue'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {ACCENT_THEMES.map((theme) => {
            const active = accentId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onChangeAccent(theme.id)}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                  active
                    ? 'bg-[#F8FAFC] border-[#0F172A] shadow-sm'
                    : 'bg-white border-[#E2E8F0] hover:border-[#94A3B8]'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center shadow-inner"
                  style={{ backgroundColor: theme.primary }}
                >
                  {active && <Check className="w-4 h-4 text-white" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A] truncate">
                    {theme.name}
                  </p>
                  <p className="text-[10px] text-[#64748B] truncate">
                    {active ? 'Active' : 'Select'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Realms of Nature Background Gallery */}
      <section className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-6 space-y-4 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Waves className="w-5 h-5 accent-text" />
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Realms of Nature Backgrounds
              </h3>
              <p className="text-xs text-[#64748B]">
                Default is Coral Sea. Pick any living nature sanctuary to transform your Forge workspace.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold accent-text">
            {NATURE_REALMS.find((r) => r.id === realmId)?.name || 'Coral Sea'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {NATURE_REALMS.map((realm) => {
            const active = realmId === realm.id;
            return (
              <button
                key={realm.id}
                type="button"
                onClick={() => onChangeRealm(realm.id)}
                className={`group relative overflow-hidden rounded-2xl border-2 text-left h-36 cursor-pointer transition-all shadow-sm ${
                  active
                    ? 'accent-border ring-2 accent-ring shadow-md'
                    : 'border-transparent hover:border-[#94A3B8]'
                }`}
                style={{ background: realm.fallbackBg }}
              >
                <img
                  src={realm.image}
                  alt={realm.name}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                  <div className="flex justify-end">
                    {active && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg accent-bg-static text-white text-[11px] font-semibold shadow-sm">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="font-display text-base font-bold text-white leading-tight">
                      {realm.name}
                    </p>
                    <p className="text-[11px] text-white/85 mt-0.5">
                      {realm.tagline}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Push Notifications & Motion Effects */}
      <section className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-6 space-y-4 shadow-md">
        <div className="flex items-center gap-2.5">
          <BellRing className="w-5 h-5 accent-text" />
          <h3 className="font-display text-lg font-semibold text-[#0F172A]">
            Push Notifications &amp; Effects
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#0F172A]">Browser push</p>
              <p className="text-xs text-[#64748B] truncate">
                {browserPermission === 'granted' ? 'Active' : 'In-app live'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={onRequestPushPermission}
                  className="px-2.5 py-1.5 rounded-lg accent-bg text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Enable
                </button>
              )}
              <button
                type="button"
                onClick={onSendTestPush}
                className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                Test
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#0F172A]">Live realm motion</p>
              <p className="text-xs text-[#64748B] truncate">
                {bubblesEnabled ? 'Animated particles on' : 'Still backdrop'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleBubbles}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                bubblesEnabled
                  ? 'accent-soft-bg accent-text-strong'
                  : 'bg-[#E2E8F0] text-[#334155]'
              }`}
            >
              {bubblesEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#0F172A]">Intro splash</p>
              <p className="text-xs text-[#64748B] truncate">Replay celebration</p>
            </div>
            <button
              type="button"
              onClick={onReplaySplash}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
