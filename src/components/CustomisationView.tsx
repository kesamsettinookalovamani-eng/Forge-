import { useState } from 'react';
import {
  Box,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  Library,
  Loader2,
  Mail,
  Music,
  Send,
  Wrench,
} from 'lucide-react';
import {
  ASSETS,
  CUSTOM_SERVICES,
  CUSTOM_SERVICE_OPTIONS,
  FREE_IOT_OFFERINGS,
  OWNER_EMAIL,
  STUDIO_BRAND,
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

const SERVICE_ICONS: Record<string, typeof Box> = {
  stl: Box,
  circuits: Cpu,
  firmware: Code2,
  libraries: Library,
  media: Music,
  bundle: Wrench,
};

export function CustomisationView({
  channelId,
  authToken,
  currentUser,
  onRequestSubmitted,
  savedRequests,
}: CustomisationViewProps) {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(CUSTOM_SERVICES[0].id);
  const [serviceType, setServiceType] = useState(CUSTOM_SERVICE_OPTIONS[0]);
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [timeline, setTimeline] = useState('Flexible');
  const [contactEmail, setContactEmail] = useState(currentUser?.email || '');
  const [contactPhone, setContactPhone] = useState(currentUser?.phone || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);

  const selectedService =
    CUSTOM_SERVICES.find((s) => s.id === selectedServiceId) || CUSTOM_SERVICES[0];

  const mailtoUrl = buildMailtoHref({
    serviceType,
    title,
    brief,
    timeline,
    contactEmail: contactEmail || currentUser?.email || '',
    contactPhone: contactPhone || currentUser?.phone || '',
  });

  const handleSelectServiceCard = (id: string) => {
    setSelectedServiceId(id);
    const match = CUSTOM_SERVICES.find((s) => s.id === id);
    if (match) {
      setServiceType(match.serviceOption);
    }
  };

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
          planId: serviceType.toLowerCase().includes('free') ? 'free' : 'custom',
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
        `Request saved for "${serviceType}". Click "Open email draft" below to send your full brief directly to ${OWNER_EMAIL}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white/95 backdrop-blur-md border border-white/70 rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-lg">
          <div>
            <p className="text-xs font-semibold accent-text">
              No Paid Plans · Custom Services by {STUDIO_BRAND}
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-[#0F172A] leading-tight">
              Forge is free — custom work depends only on the service you need.
            </h2>
            <p className="mt-3 text-sm text-[#475569] leading-relaxed max-w-xl">
              There are no paid plans or subscriptions in Forge. Simply email Akash for what your project needs — including 3D STL files, circuit connections, Arduino/ESP firmware, libraries, code files, custom images, or songs.
            </p>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs text-[#334155]">
              {FREE_IOT_OFFERINGS.map((item) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 accent-text shrink-0" />
                  <span className="font-medium truncate">{item.title}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">Direct email inbox ({STUDIO_BRAND})</p>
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
                    <Check className="w-3.5 h-3.5 accent-text" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy email
                  </>
                )}
              </button>
              <a
                href={mailtoUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                Email Akash
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-white/40 bg-[#0F172A] min-h-[240px] shadow-lg">
          <img
            src={ASSETS.customMusic}
            alt="Forge IoT customisation, 3D STL files, firmware and audio studio by Akash Solutions"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
              Choose the service you need
            </h3>
            <p className="text-xs text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
              No monthly tiers — every request is handled and scoped individually based on the exact service requested.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {CUSTOM_SERVICES.map((service) => {
            const active = selectedServiceId === service.id;
            const Icon = SERVICE_ICONS[service.id] ?? Box;
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleSelectServiceCard(service.id)}
                className={`text-left rounded-2xl p-6 border transition-all flex flex-col justify-between cursor-pointer ${
                  active
                    ? 'accent-soft-bg accent-border shadow-md'
                    : 'bg-white/95 border-[#E2E8F0] hover:border-[#94A3B8]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] accent-text flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold text-[#64748B]">
                      {service.category}
                    </span>
                  </div>

                  <h4 className="mt-4 font-display text-lg font-bold text-[#0F172A]">
                    {service.title}
                  </h4>
                  <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                    {service.desc}
                  </p>

                  <ul className="mt-4 space-y-2 text-xs text-[#334155]">
                    {service.deliverables.map((d, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 accent-text shrink-0 mt-0.5" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 pt-3 border-t border-[#CBD5E1]/60 flex items-center justify-between text-xs font-semibold accent-text">
                  <span>{active ? 'Selected service' : 'Request this service'}</span>
                  <span className="text-[11px] font-normal text-[#64748B]">
                    Quoted by scope
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white/95 border border-[#E2E8F0] rounded-2xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Request: {selectedService.title}
            </h3>
            <span className="text-xs text-[#64748B]">No paid plan required</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="service-type-select"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                What service do you need?
              </label>
              <select
                id="service-type-select"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm bg-white accent-focus focus:outline-none"
              >
                {CUSTOM_SERVICE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="service-timeline-input"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Target timeline
              </label>
              <input
                id="service-timeline-input"
                type="text"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                placeholder="e.g., Within 3 days"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm accent-focus focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="service-title-input"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Project title
            </label>
            <input
              id="service-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., ESP32 Rover Chassis STL & BLE Firmware"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm accent-focus focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="service-brief-input"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Brief (STL dimensions, circuit connections, firmware, libraries, code files, images, songs)
            </label>
            <textarea
              id="service-brief-input"
              rows={4}
              required
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Tell Akash your board (Arduino / HM-10 / HC-05 / ESP32), STL part sizes, pins, or files you need…"
              className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm accent-focus focus:outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="service-email-input"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Your email
              </label>
              <input
                id="service-email-input"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm accent-focus focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="service-phone-input"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Your phone (optional)
              </label>
              <input
                id="service-phone-input"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm accent-focus focus:outline-none"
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
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl accent-bg text-white text-sm font-semibold disabled:opacity-60 transition-colors cursor-pointer"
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

        <div className="lg:col-span-5 bg-white/95 border border-[#E2E8F0] rounded-2xl p-6 space-y-4 shadow-sm">
          <h3 className="font-display text-lg font-semibold text-[#0F172A]">
            Your IoT requests
          </h3>
          {savedRequests.length === 0 ? (
            <p className="text-sm text-[#64748B] leading-relaxed">
              Pick any service above (like 3D STL files, wiring, firmware, or songs) and send your brief directly to{' '}
              <span className="font-mono text-xs text-[#0F172A] break-all">{OWNER_EMAIL}</span>.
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
                    <span className="text-[11px] font-medium accent-text shrink-0">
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
