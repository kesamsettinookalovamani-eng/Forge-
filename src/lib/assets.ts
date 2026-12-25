import type { CustomPlan } from '../types/forge';

export const OWNER_EMAIL = 'kesamsettinookalovamani@gmail.com';

export const ASSETS = {
  emoAvatar: '/src/assets/images/emo_mascot_avatar_1798174030309.jpg',
  emoCelebrating: '/src/assets/images/emo_celebrating_1798174030123.jpg',
  studioHero: '/src/assets/images/forge_studio_hero_1798174031224.jpg',
  customMusic: '/src/assets/images/custom_studio_music_1798174029774.jpg',
  coralReefBg: '/src/assets/images/coral_reef_ocean_bg_1798174813008.jpg',
};

export const CUSTOM_PLANS: CustomPlan[] = [
  {
    id: 'starter',
    name: 'Starter Custom',
    audience: 'For solo creators & birthdays',
    priceLabel: '$29 / project',
    turnaround: '48–72 hours',
    revisions: '2 rounds of edits',
    idealFor: 'Custom celebration songs, short lyric videos, or social promo clips.',
    deliverables: [
      '1 custom song track (up to 2 min) or short promo video',
      'Lyrics sheet or caption script included',
      'High-resolution MP3/WAV or MP4 delivery',
      'Direct email feedback with the Forge creator',
    ],
  },
  {
    id: 'creator',
    name: 'Creator Pro',
    audience: 'For launches & YouTube channels',
    priceLabel: '$79 / project',
    turnaround: '3–5 days',
    revisions: '4 rounds of edits',
    idealFor: 'Full custom songs with animated music videos or branded PPT launch decks.',
    deliverables: [
      'Full custom song (up to 4 min) + lyric or concept video',
      'Custom thumbnail artwork & social cutdowns',
      'Optional editable 10-slide PowerPoint deck',
      'Priority email turnaround & source stems',
    ],
  },
  {
    id: 'studio',
    name: 'Studio Bespoke',
    audience: 'For brands, films & events',
    priceLabel: 'Custom quote',
    turnaround: 'Tailored schedule',
    revisions: 'Unlimited within scope',
    idealFor: 'End-to-end custom songs, cinematic videos, brand identity, and full web builds.',
    deliverables: [
      'Multiple original tracks, jingles, or full soundtracks',
      'Directed long-form videos & custom motion graphics',
      'Interactive decks, copywriting, and custom code builds',
      'Dedicated direct collaboration via email',
    ],
  },
];

export const CUSTOM_SERVICE_OPTIONS = [
  'Custom Song & Lyrics',
  'Custom Music Video',
  'Custom Short / Promo Video',
  'Custom Presentation (PPT)',
  'Custom Website / Code Build',
  'Full Creative Bundle',
];

export function buildMailtoHref(params: {
  planName: string;
  serviceType: string;
  title: string;
  brief: string;
  timeline: string;
  contactEmail: string;
  contactPhone?: string;
}): string {
  const subject = `[Forge Customisation] ${params.planName} — ${params.title || params.serviceType}`;
  const body = [
    `Hello Forge Team,`,
    ``,
    `I would like to request a custom project:`,
    `• Plan: ${params.planName}`,
    `• Service: ${params.serviceType}`,
    `• Project Title: ${params.title || 'TBD'}`,
    `• Target Timeline: ${params.timeline || 'Flexible'}`,
    `• My Email: ${params.contactEmail || 'Not provided'}`,
    params.contactPhone ? `• My Phone: ${params.contactPhone}` : null,
    ``,
    `Project Brief:`,
    params.brief || '(Add your song theme, mood, lyrics, or video vision here.)',
    ``,
    `Sent via Forge Studio`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return `mailto:${OWNER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
