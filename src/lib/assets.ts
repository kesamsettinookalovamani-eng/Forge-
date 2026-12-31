import type { CustomServiceOffering, RealmId } from '../types/forge';
import {
  CREATOR_NAME,
  OTHER_APP_HOST,
  OTHER_APP_NAME,
  OTHER_APP_URL,
  OWNER_EMAIL,
  STUDIO_BRAND,
  safeMailtoHref,
} from './forgeLogic';

export {
  OWNER_EMAIL,
  STUDIO_BRAND,
  CREATOR_NAME,
  OTHER_APP_NAME,
  OTHER_APP_HOST,
  OTHER_APP_URL,
};

export const ASSETS = {
  emoAvatar: '/src/assets/images/emo_mascot_avatar_1798174030309.jpg',
  emoCelebrating: '/src/assets/images/emo_celebrating_1798174030123.jpg',
  studioHero: '/src/assets/images/forge_studio_hero_1798174031224.jpg',
  customMusic: '/src/assets/images/custom_studio_music_1798174029774.jpg',
  coralReefBg: '/src/assets/images/coral_reef_ocean_bg_1798174813008.jpg',
  realmForest: '/src/assets/images/realm_emerald_forest_1798190987132.jpg',
  realmAurora: '/src/assets/images/realm_aurora_peaks_1798190989155.jpg',
  realmSakura: '/src/assets/images/realm_cherry_blossom_1798190989815.jpg',
  realmCanyon: '/src/assets/images/realm_golden_savanna_1798190990088.jpg',
  realmLagoon: '/src/assets/images/realm_biolum_cove_1798190986950.jpg',
};

export interface NatureRealm {
  id: RealmId;
  name: string;
  tagline: string;
  image: string;
  fallbackBg: string;
  overlayClass: string;
  headerBg: string;
  particleMode: 'ocean' | 'fireflies' | 'aurora' | 'sakura' | 'dust' | 'biolum';
  suggestedAccent: 'ocean' | 'teal' | 'forest' | 'amber' | 'rose' | 'indigo';
}

export const NATURE_REALMS: NatureRealm[] = [
  {
    id: 'coral',
    name: 'Coral Sea',
    tagline: 'Live reef water, caustics & fish',
    image: ASSETS.coralReefBg,
    fallbackBg: 'linear-gradient(160deg, #06395E 0%, #032138 55%, #021524 100%)',
    overlayClass: 'from-[#031F36]/14 via-transparent to-[#021728]/38',
    headerBg: 'bg-[#041E32]/65',
    particleMode: 'ocean',
    suggestedAccent: 'ocean',
  },
  {
    id: 'forest',
    name: 'Emerald Forest',
    tagline: 'Sunbeams through misty pines',
    image: ASSETS.realmForest,
    fallbackBg: 'linear-gradient(160deg, #1E3A2A 0%, #10241A 55%, #09140E 100%)',
    overlayClass: 'from-[#0E1F15]/28 via-[#0B1910]/15 to-[#060F0A]/52',
    headerBg: 'bg-[#0B1D13]/70',
    particleMode: 'fireflies',
    suggestedAccent: 'forest',
  },
  {
    id: 'aurora',
    name: 'Aurora Peaks',
    tagline: 'Alpine lake & northern lights',
    image: ASSETS.realmAurora,
    fallbackBg: 'linear-gradient(160deg, #0C2538 0%, #0B192E 55%, #050D1A 100%)',
    overlayClass: 'from-[#061322]/20 via-transparent to-[#030A14]/48',
    headerBg: 'bg-[#071525]/70',
    particleMode: 'aurora',
    suggestedAccent: 'teal',
  },
  {
    id: 'sakura',
    name: 'Cherry Blossom',
    tagline: 'Sunrise pond & drifting petals',
    image: ASSETS.realmSakura,
    fallbackBg: 'linear-gradient(160deg, #6E3B4B 0%, #3E2230 55%, #1E1118 100%)',
    overlayClass: 'from-[#2A131E]/48 via-[#1E0F18]/28 to-[#160B12]/56',
    headerBg: 'bg-[#2C1420]/68',
    particleMode: 'sakura',
    suggestedAccent: 'rose',
  },
  {
    id: 'canyon',
    name: 'Golden Canyon',
    tagline: 'Warm sunset dunes & twilight sky',
    image: ASSETS.realmCanyon,
    fallbackBg: 'linear-gradient(160deg, #5C3419 0%, #2F1A0F 55%, #170C07 100%)',
    overlayClass: 'from-[#24130A]/26 via-transparent to-[#140905]/52',
    headerBg: 'bg-[#25130A]/70',
    particleMode: 'dust',
    suggestedAccent: 'amber',
  },
  {
    id: 'lagoon',
    name: 'Bioluminescent Cove',
    tagline: 'Glowing midnight waves & stars',
    image: ASSETS.realmLagoon,
    fallbackBg: 'linear-gradient(160deg, #0B1E3D 0%, #071329 55%, #030914 100%)',
    overlayClass: 'from-[#040B1A]/18 via-transparent to-[#02060F]/48',
    headerBg: 'bg-[#050E22]/72',
    particleMode: 'biolum',
    suggestedAccent: 'indigo',
  },
];

export const AVATAR_PRESETS = [
  { id: 'emo-happy', label: 'Emo Classic', url: ASSETS.emoAvatar },
  { id: 'emo-joy', label: 'Emo Joy', url: ASSETS.emoCelebrating },
  { id: 'studio', label: 'Forge Lab', url: ASSETS.studioHero },
  { id: 'music', label: 'Audio Studio', url: ASSETS.customMusic },
];

export const FREE_IOT_OFFERINGS = [
  {
    id: 'stl',
    title: '3D STL Files',
    desc: 'Custom 3D printable enclosures, robot chassis, sensor mounts & gears.',
  },
  {
    id: 'circuits',
    title: 'Circuit Connections',
    desc: 'Custom wiring layouts for Arduino, HC-05, BLE, L298N, relays & ESP pins.',
  },
  {
    id: 'firmware',
    title: 'Firmware & Code Files',
    desc: 'Ready-to-flash Arduino (.ino), ESP32/ESP8266, and command code files.',
  },
  {
    id: 'libraries',
    title: 'Libraries & Setup',
    desc: 'Curated IoT libraries, board configs, and baud-rate troubleshooting.',
  },
  {
    id: 'images',
    title: 'Custom Images',
    desc: 'Project thumbnails, wiring visuals, icons, and showcase graphics.',
  },
  {
    id: 'songs',
    title: 'Songs & Audio',
    desc: 'Custom project songs, sound effects, and voice alert audio tracks.',
  },
];

export const CUSTOM_SERVICES: CustomServiceOffering[] = [
  {
    id: 'stl',
    title: '3D STL Files & Enclosures',
    category: '3D Printing',
    desc: 'Custom CAD/STL parts designed around your Arduino, ESP32, battery pack, motors, or sensors.',
    deliverables: [
      'Print-ready .STL files for FDM / resin printers',
      'Snap-fit sensor mounts, brackets & chassis',
      'Exact screw & port clearances for your boards',
    ],
    serviceOption: '3D STL Files & Printable Parts',
  },
  {
    id: 'circuits',
    title: 'Circuit Connections & Pinouts',
    category: 'Electronics',
    desc: 'Clear wiring diagrams and pin maps so your BLE module, drivers, and relays connect safely.',
    deliverables: [
      'Step-by-step wiring pinout & voltage notes',
      'Arduino / ESP32 / HC-05 / HM-10 mapping',
      'Power, relay & motor driver safety checks',
    ],
    serviceOption: 'Custom Circuit Connections & Pinout',
  },
  {
    id: 'firmware',
    title: 'Firmware & Code Files',
    category: 'Programming',
    desc: 'Ready-to-flash Arduino (.ino) and ESP32/ESP8266 sketches matching your Forge button commands.',
    deliverables: [
      'Clean commented .ino / .h / .cpp code files',
      'Exact match for your Forge button commands',
      'BLE UART, Classic Bluetooth or Wi-Fi support',
    ],
    serviceOption: 'Arduino / ESP Firmware & Code Files',
  },
  {
    id: 'libraries',
    title: 'Libraries & Debugging',
    category: 'Setup Help',
    desc: 'Help choosing, fixing, or configuring IoT libraries, board managers, and serial errors.',
    deliverables: [
      'Compatible library recommendations & versions',
      'Upload error & baud-rate troubleshooting',
      'Sensor calibration & integration guidance',
    ],
    serviceOption: 'Custom Libraries & Troubleshooting',
  },
  {
    id: 'media',
    title: 'Images, Songs & Audio',
    category: 'Creative Assets',
    desc: 'Custom visuals, project diagrams, background music, and audio alerts for demos or showcases.',
    deliverables: [
      'Custom project posters, icons & wiring visuals',
      'Original songs, sound effects & voice prompts',
      'Ready-to-use files tailored to your theme',
    ],
    serviceOption: 'Custom Images, Songs & Audio Tracks',
  },
  {
    id: 'bundle',
    title: 'Complete IoT Project Help',
    category: 'Full Custom',
    desc: 'Combine STL files, circuit connections, firmware, libraries, images, and audio in one email.',
    deliverables: [
      'Scoped purely by the items you request',
      'Direct collaboration with K Jagan Akash',
      'Great for college, school, maker & demo builds',
    ],
    serviceOption: 'Complete IoT Project Bundle',
  },
];

export const CUSTOM_SERVICE_OPTIONS = [
  '3D STL Files & Printable Parts',
  'Custom Circuit Connections & Pinout',
  'Arduino / ESP Firmware & Code Files',
  'Custom Libraries & Troubleshooting',
  'Custom Images, Songs & Audio Tracks',
  'Complete IoT Project Bundle',
  'Free IoT Guidance (Akash Solutions)',
];

export function buildMailtoHref(params: {
  serviceType: string;
  title: string;
  brief: string;
  timeline: string;
  contactEmail: string;
  contactPhone?: string;
  planName?: string;
}): string {
  return safeMailtoHref(params);
}
