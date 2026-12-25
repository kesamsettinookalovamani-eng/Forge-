import { BellRing, CheckCircle2, LogOut, Mail, Phone, RotateCcw, ShieldCheck, Waves } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { AuthUser } from '../types/forge';

interface AccountViewProps {
  user: AuthUser | null;
  browserPermission: NotificationPermission | 'unsupported';
  bubblesEnabled: boolean;
  googleLoading?: boolean;
  googleError?: string;
  onToggleBubbles: () => void;
  onReplaySplash: () => void;
  onOpenAuth: (method: 'email' | 'phone') => void;
  onGoogleSignIn?: () => void;
  onSignOut: () => void;
  onRequestPushPermission: () => void;
  onSendTestPush: () => void;
}

export function AccountView({
  user,
  browserPermission,
  bubblesEnabled,
  googleLoading = false,
  googleError = '',
  onToggleBubbles,
  onReplaySplash,
  onOpenAuth,
  onGoogleSignIn,
  onSignOut,
  onRequestPushPermission,
  onSendTestPush,
}: AccountViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            Verification &amp; Settings
          </h2>
          <p className="mt-1 text-sm text-sky-50/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]">
            Manage real-time email and phone verification, push notifications, and live coral reef animations.
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Identity & Dual Verification */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0284C7]" />
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Real-Time Verification
            </h3>
          </div>

          <div className="space-y-3">
            {/* Email row */}
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3 min-w-0">
                <Mail className="w-4 h-4 text-[#0284C7] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A]">Email address</p>
                  <p className="text-xs text-[#64748B] truncate">
                    {user?.email || 'Not verified yet'}
                  </p>
                </div>
              </div>
              {user?.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('email')}
                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-medium hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
                >
                  Verify email
                </button>
              )}
            </div>

            {/* Phone row */}
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3 min-w-0">
                <Phone className="w-4 h-4 text-[#0284C7] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0F172A]">Phone number</p>
                  <p className="text-xs text-[#64748B] truncate">
                    {user?.phone || 'Not verified yet'}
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
                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-medium hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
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
                label={user ? 'Verify email with Google' : 'Sign in with Google'}
              />
              {googleError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                  {googleError}
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-[#64748B] leading-relaxed">
            {user?.emailVerified && user?.phoneVerified
              ? 'Both email and phone are verified for this session.'
              : 'Sign in with Google or verify both email and phone for full dual verification.'}
          </p>
        </div>

        {/* Push Notifications & Atmosphere */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-[#0284C7]" />
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Push Notifications & Effects
            </h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Browser push alerts</p>
                <p className="text-xs text-[#64748B]">
                  {browserPermission === 'granted'
                    ? 'Active on this device'
                    : browserPermission === 'denied'
                    ? 'Blocked in browser settings (in-app push still live)'
                    : 'Allow OS notifications for live codes & completion alerts'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {browserPermission === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestPushPermission}
                    className="px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-medium hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
                  >
                    Enable
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSendTestPush}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
                >
                  Test
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3">
                <Waves className="w-4 h-4 text-[#0284C7] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">Live coral reef &amp; bubbles</p>
                  <p className="text-xs text-[#64748B]">
                    {bubblesEnabled ? 'Underwater reef video motion & sea life active' : 'Motion paused for a still backdrop'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleBubbles}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  bubblesEnabled
                    ? 'bg-[#E0F2FE] text-[#0369A1]'
                    : 'bg-[#E2E8F0] text-[#334155]'
                }`}
              >
                {bubblesEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center gap-3">
                <RotateCcw className="w-4 h-4 text-[#0284C7] shrink-0" />
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">Intro splash & loader</p>
                  <p className="text-xs text-[#64748B]">Replay the 🎉 splash, bubbles, and loader</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onReplaySplash}
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                Replay
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
