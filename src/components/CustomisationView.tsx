import { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Mail, Send } from 'lucide-react';
import {
  ASSETS,
  CUSTOM_PLANS,
  CUSTOM_SERVICE_OPTIONS,
  OWNER_EMAIL,
  buildMailtoHref,
} from '../lib/assets';
import type { AuthUser, CustomRequestRecord } from '../types/forge';

interface CustomisationViewProps {
  channelId: string;
  authToken: string | null;
  currentUser: AuthUser | null;
  onRequestSubmitted: (req: CustomRequestRecord) => void;
  savedRequests: CustomRequestRecord[];
}

export function CustomisationView({
  channelId,
  authToken,
  currentUser,
  onRequestSubmitted,
  savedRequests,
}: CustomisationViewProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<'starter' | 'creator' | 'studio'>('creator');
  const [serviceType, setServiceType] = useState(CUSTOM_SERVICE_OPTIONS[0]);
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [timeline, setTimeline] = useState('Within 5 days');
  const [contactEmail, setContactEmail] = useState(currentUser?.email || '');
  const [contactPhone, setContactPhone] = useState(currentUser?.phone || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const selectedPlan = CUSTOM_PLANS.find((p) => p.id === selectedPlanId) || CUSTOM_PLANS[1];

  const mailtoUrl = buildMailtoHref({
    planName: selectedPlan.name,
    serviceType,
    title,
    brief,
    timeline,
    contactEmail: contactEmail || currentUser?.email || '',
    contactPhone: contactPhone || currentUser?.phone || '',
  });

  const handleCopyOwnerEmail = async () => {
    try {
      await navigator.clipboard.writeText(OWNER_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/custom-requests', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          planId: selectedPlanId,
          serviceType,
          title: title.trim(),
          brief: brief.trim(),
          timeline: timeline.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          channelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save request.');
      onRequestSubmitted(data.request);
      setSuccessMsg(
        `Request logged under ${selectedPlan.name}. Click "Email ${OWNER_EMAIL}" below to send your full brief directly.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Editorial Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-[#0284C7]">Customisation Studio</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#0F172A] leading-tight">
              Custom songs, music videos, and bespoke builds made for you.
            </h2>
            <p className="mt-3 text-sm text-[#475569] leading-relaxed max-w-xl">
              Choose a plan below, share your vision, and contact our direct production inbox for tailored songs, lyric videos, presentations, and creative bundles.
            </p>
          </div>

          <div className="mt-6 pt-5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">Direct custom orders inbox</p>
              <p className="text-sm font-semibold text-[#0F172A] font-mono break-all">
                {OWNER_EMAIL}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyOwnerEmail}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
              >
                {copiedEmail ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D9488]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy email
                  </>
                )}
              </button>
              <a
                href={mailtoUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                Email directly
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0] min-h-[240px]">
          <img
            src={ASSETS.customMusic}
            alt="Minimalist audio production studio with synthesizer and headphones"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {CUSTOM_PLANS.map((plan) => {
          const active = selectedPlanId === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanId(plan.id)}
              className={`text-left rounded-2xl p-6 border transition-all flex flex-col justify-between cursor-pointer ${
                active
                  ? 'bg-[#F0F9FF] border-[#0284C7] shadow-sm'
                  : 'bg-white border-[#E2E8F0] hover:border-[#BAE6FD]'
              }`}
            >
              <div>
                <p className="text-xs text-[#64748B]">{plan.audience}</p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#0F172A]">
                  {plan.name}
                </h3>
                <p className="mt-2 font-display text-2xl font-bold text-[#0284C7] tabular-nums">
                  {plan.priceLabel}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {plan.turnaround} · {plan.revisions}
                </p>

                <ul className="mt-5 space-y-2 text-xs text-[#334155]">
                  {plan.deliverables.map((d, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-3 border-t border-[#E2E8F0]/80 text-xs font-semibold text-[#0284C7]">
                {active ? 'Selected plan' : 'Choose this plan'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Order Request Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Prepare your brief ({selectedPlan.name})
            </h3>
            <span className="text-xs text-[#64748B]">{selectedPlan.priceLabel}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                What do you need?
              </label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm bg-white focus:border-[#0284C7] focus:outline-none"
              >
                {CUSTOM_SERVICE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                Target timeline
              </label>
              <input
                type="text"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                placeholder="e.g., Within 3 days"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Project title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Birthday Anthem & Lyric Video for Priya"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Brief (style, lyrics mood, references, duration)
            </label>
            <textarea
              rows={4}
              required
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Share the occasion, musical genre, language, names to include, or video vibe…"
              className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm focus:border-[#0284C7] focus:outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                Your email
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                Your phone (optional)
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
              {error}
            </p>
          )}
          {successMsg && (
            <p className="text-xs text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl px-3 py-2">
              {successMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0284C7] text-white text-sm font-semibold hover:bg-[#0369A1] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving brief…
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Save request
                </>
              )}
            </button>

            <a
              href={mailtoUrl}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors"
            >
              <Mail className="w-4 h-4" />
              Open email draft
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        </form>

        {/* Saved Requests */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#0F172A]">
            Your custom requests
          </h3>
          {savedRequests.length === 0 ? (
            <p className="text-sm text-[#64748B] leading-relaxed">
              Once you prepare a brief on the left, it appears here alongside a direct mail link to{' '}
              <span className="font-mono text-xs text-[#0F172A]">{OWNER_EMAIL}</span>.
            </p>
          ) : (
            <div className="space-y-3">
              {savedRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {req.title}
                    </p>
                    <span className="text-[11px] font-medium text-[#0284C7] shrink-0">
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {req.serviceType} · {req.timeline}
                  </p>
                  <p className="text-xs text-[#475569] line-clamp-2">{req.brief}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
