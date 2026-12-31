import { ArrowUpRight, Compass, Mail } from 'lucide-react';
import {
  CREATOR_NAME,
  OTHER_APP_HOST,
  OTHER_APP_NAME,
  OTHER_APP_URL,
  OWNER_EMAIL,
  STUDIO_BRAND,
} from '../lib/assets';

interface AppFooterProps {
  onOpenCustomise: () => void;
  onOpenAccount: () => void;
}

export function AppFooter({ onOpenCustomise, onOpenAccount }: AppFooterProps) {
  return (
    <footer className="mt-12 space-y-6 pb-28">
      {/* Attractive Spotlight Card for Our Other App: Lumina Skillverse */}
      <section
        aria-label="Our other apps"
        className="relative overflow-hidden rounded-3xl border border-white/25 bg-[#081523]/82 backdrop-blur-xl shadow-2xl p-6 sm:p-8"
      >
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--accent-bright), transparent 70%)' }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--accent), transparent 70%)' }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold accent-bright-text">
              <Compass className="w-4 h-4 shrink-0" />
              <span>Our Other Apps · {STUDIO_BRAND}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Explore {OTHER_APP_NAME}
            </h2>
            <p className="text-sm text-slate-200/90 leading-relaxed">
              Level up beyond hardware with interactive learning paths, practical skill building, and creative tools designed by {STUDIO_BRAND}.
            </p>
            <p className="text-xs font-mono text-slate-300/85">
              {OTHER_APP_HOST}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={OTHER_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl accent-bg text-white text-sm font-semibold transition-colors shadow-lg whitespace-nowrap shrink-0"
            >
              Visit {OTHER_APP_NAME}
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Quiet Attribution & Direct Contact Footer */}
      <div className="rounded-2xl border border-white/15 bg-[#041422]/65 backdrop-blur-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-200/90">
        <div className="space-y-0.5">
          <p className="font-display text-sm font-semibold text-white">
            forge <span className="font-sans font-normal text-slate-300/90">· made by {STUDIO_BRAND}</span>
          </p>
          <p className="text-[11px] text-slate-300/80">
            Created by {CREATOR_NAME} · Wireless IoT Command Panels &amp; Customisation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={onOpenCustomise}
            className="hover:text-white hover:underline cursor-pointer whitespace-nowrap"
          >
            Free IoT Services
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="hover:text-white hover:underline cursor-pointer whitespace-nowrap"
          >
            Realms &amp; Themes
          </button>
          <a
            href={OTHER_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white hover:underline whitespace-nowrap"
          >
            {OTHER_APP_HOST}
          </a>
          <a
            href={`mailto:${OWNER_EMAIL}`}
            className="inline-flex items-center gap-1.5 accent-bright-text hover:text-white hover:underline whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            {OWNER_EMAIL}
          </a>
        </div>
      </div>
    </footer>
  );
}
