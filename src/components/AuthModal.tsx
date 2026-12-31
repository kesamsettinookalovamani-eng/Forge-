import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Mail, Phone, ShieldCheck, X } from 'lucide-react';
import { EmoFace } from './EmoFace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { googleSignIn } from '../lib/googleAuth';
import type { AuthUser } from '../types/forge';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  channelId: string;
  authToken: string | null;
  currentUser: AuthUser | null;
  initialMethod?: 'email' | 'phone';
  browserPermission: NotificationPermission | 'unsupported';
  onRequestPushPermission: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function AuthModal({
  open,
  onClose,
  channelId,
  authToken,
  currentUser,
  initialMethod = 'email',
  browserPermission,
  onRequestPushPermission,
  onAuthenticated,
}: AuthModalProps) {
  const [method, setMethod] = useState<'email' | 'phone'>(initialMethod);
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [identifier, setIdentifier] = useState('');
  const [step, setStep] = useState<'input' | 'otp' | 'success'>('input');
  const [challengeId, setChallengeId] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');
  const [otp, setOtp] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verifiedMethod, setVerifiedMethod] = useState<'google' | 'email' | 'phone'>(initialMethod);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMethod(initialMethod);
      setVerifiedMethod(initialMethod);
      setStep('input');
      setOtp('');
      setError('');
      setGoogleLoading(false);
      setDisplayName(currentUser?.displayName || '');
      setIdentifier(
        initialMethod === 'email'
          ? currentUser?.email || ''
          : currentUser?.phone || ''
      );
    }
  }, [open, initialMethod, currentUser]);

  useEffect(() => {
    if (step !== 'otp' || !expiresAt) return;
    const tick = () => {
      setRemainingSec(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [step, expiresAt]);

  if (!open) return null;

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          method,
          identifier: identifier.trim(),
          displayName: displayName.trim(),
          channelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send verification code.');
      setChallengeId(data.challengeId);
      setMaskedTarget(data.maskedTarget);
      setExpiresAt(data.expiresAt);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: otp.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid verification code.');
      onAuthenticated(data.token, data.user);
      setVerifiedMethod(method);
      setStep('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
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
      onAuthenticated(data.token, data.user);
      // Direct sign-in: no verification code or intermediate confirmation screen
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0 bg-[#0F172A]/35 backdrop-blur-[3px] cursor-default"
        aria-label="Close sign in"
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-[#E2E8F0] rounded-3xl shadow-2xl overflow-hidden animate-pop-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#F1F5F9]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 accent-text" />
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              {currentUser ? 'Verify contact method' : 'Sign in to forge'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {step === 'input' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <GoogleSignInButton
                  onClick={handleGoogleSignIn}
                  loading={googleLoading}
                  disabled={loading}
                />
                <p className="text-[11px] text-center text-[#64748B]">
                  Select your Google account and confirm to sign in directly — no verification code needed.
                </p>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-[#E2E8F0]" />
                <span className="px-3 text-[11px] font-medium text-[#64748B] whitespace-nowrap">
                  or verify with email / phone
                </span>
                <div className="flex-1 border-t border-[#E2E8F0]" />
              </div>

              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('email');
                    setIdentifier(currentUser?.email || '');
                    setError('');
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    method === 'email'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Mail className="w-4 h-4" />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('phone');
                    setIdentifier(currentUser?.phone || '');
                    setError('');
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    method === 'phone'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Phone className="w-4 h-4" />
                  Phone
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1.5">
                  Display name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How Emo should greet you"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1.5">
                  {method === 'email' ? 'Email address' : 'Phone number (with country code)'}
                </label>
                <input
                  type={method === 'email' ? 'email' : 'tel'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={method === 'email' ? 'you@example.com' : '+91 98765 43210'}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                />
              </div>

              <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3.5 flex items-start gap-3">
                <BellRing className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                <div className="text-xs text-[#334155] leading-relaxed">
                  Your 6-digit code is delivered in real time through Forge Push Notifications.
                  {browserPermission === 'default' && (
                    <button
                      type="button"
                      onClick={onRequestPushPermission}
                      className="block mt-1 font-semibold text-[#0284C7] hover:underline cursor-pointer"
                    >
                      Enable browser push alerts now
                    </button>
                  )}
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full py-3 rounded-xl accent-bg text-white text-sm font-semibold disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {loading ? 'Sending live code…' : `Send ${method} verification code`}
                </button>
              </form>
            </div>
          )}

          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="text-center">
                <p className="text-sm font-medium text-[#0F172A]">
                  Enter your 6-digit verification code
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Sent via live push notification for {maskedTarget}
                </p>
              </div>

              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full text-center font-mono text-2xl font-semibold tracking-[0.45em] rounded-xl border border-[#CBD5E1] px-4 py-3.5 text-[#0F172A] focus:border-[#0284C7] focus:outline-none tabular-nums"
                />
                <div className="mt-2 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                  <span>Expires in {mins}:{secs}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('input');
                      setOtp('');
                      setError('');
                    }}
                    className="text-[#0284C7] font-medium hover:underline cursor-pointer"
                  >
                    Change {method} / resend
                  </button>
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full py-3 rounded-xl accent-bg text-white text-sm font-semibold disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Verifying…' : 'Verify & continue'}
              </button>
            </form>
          )}

          {step === 'success' && (
            <div className="text-center py-2 space-y-4 animate-pop-in">
              <div className="mx-auto flex items-center justify-center py-1">
                <EmoFace mood="celebrating" size="lg" />
              </div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D9488]">
                <CheckCircle2 className="w-4 h-4" />
                {verifiedMethod === 'google'
                  ? 'Google account verified'
                  : verifiedMethod === 'email'
                  ? 'Email verified'
                  : 'Phone verified'}
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                You&apos;re all set! Push alerts are active for your creations, verification updates, and custom plan requests.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors cursor-pointer"
              >
                Enter Forge Studio
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
