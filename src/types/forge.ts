export type StudioTab =
  | 'overview'
  | 'controller'
  | 'emo'
  | 'customise'
  | 'account';

export type ConnectionMode = 'sim' | 'serial' | 'bt-ble' | 'wifi-ws' | 'wifi-http';

export type LineEnding = 'none' | 'lf' | 'crlf' | 'cr';

export type WidgetKind = 'button' | 'toggle' | 'dpad' | 'slider' | 'hold' | 'stop';

export type WidgetColor = 'sky' | 'teal' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'slate';

export interface ControlWidget {
  id: string;
  kind: WidgetKind;
  label: string;
  color: WidgetColor;
  span: 1 | 2;
  x?: number;
  y?: number;
  // For 'button', 'hold', 'stop'
  pressMessage?: string;
  releaseMessage?: string;
  // For 'toggle'
  onMessage?: string;
  offMessage?: string;
  onLabel?: string;
  offLabel?: string;
  // For 'dpad' (main drive controller)
  upMessage?: string;
  downMessage?: string;
  leftMessage?: string;
  rightMessage?: string;
  stopMessage?: string;
  // For 'slider'
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  unit?: string;
  messageTemplate?: string; // e.g. "SPEED:{VALUE}"
}

export interface ControlProject {
  id: string;
  name: string;
  board: 'Arduino + HC-05' | 'ESP32 / ESP8266' | 'Arduino USB' | 'Custom STEM';
  description: string;
  connectionMode: ConnectionMode;
  baudRate: number;
  wsUrl: string;
  httpUrl: string;
  httpMethod: 'GET' | 'POST';
  lineEnding: LineEnding;
  widgets: ControlWidget[];
  updatedAt: string;
}

export interface SerialLogEntry {
  id: string;
  dir: 'tx' | 'rx' | 'sys';
  text: string;
  time: string;
}

export type EmoMood = 'happy' | 'thinking' | 'celebrating' | 'curious';

export type EmoExpression =
  | 'happy'
  | 'neutral'
  | 'curious'
  | 'thinking'
  | 'celebrating'
  | 'love'
  | 'wink'
  | 'surprised'
  | 'sleepy'
  | 'cool'
  | 'angry'
  | 'excited';

export type { RealmId, AccentThemeId } from '../lib/forgeLogic';

export interface AuthUser {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  photoUrl?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

export interface PushNotificationItem {
  id: string;
  title: string;
  body: string;
  kind: 'verification' | 'generation' | 'emo' | 'custom' | 'info';
  code?: string;
  createdAt: string;
  read: boolean;
}

export interface CanvasShapeLayer {
  kind: 'circle' | 'ellipse' | 'rect' | 'roundedRect' | 'triangle' | 'ring' | 'wave' | 'ray';
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
  rotation: number; // degrees
  color: string;
  opacity: number; // 0..1
  strokeWidth?: number;
}

export interface ImageArtworkBlueprint {
  title: string;
  caption: string;
  backgroundStart: string;
  backgroundEnd: string;
  backgroundAngle: number;
  glowColor: string;
  glowX: number;
  glowY: number;
  accentColor: string;
  layers: CanvasShapeLayer[];
  grainAmount: number;
}

export interface VideoSceneBlueprint {
  title: string;
  subtitle: string;
  narration: string;
  durationSec: number;
  bgStart: string;
  bgEnd: string;
  accent: string;
  textColor: string;
  motionStyle: 'zoom-in' | 'pan-right' | 'drift-up' | 'ripple' | 'orbit';
  particleCount: number;
  shapes: CanvasShapeLayer[];
}

export interface VideoStoryboardBlueprint {
  title: string;
  aspectRatio: '16:9' | '9:16';
  mood: string;
  totalDurationSec: number;
  scenes: VideoSceneBlueprint[];
}

export interface PptSlide {
  layout: 'title' | 'bullets' | 'metrics' | 'split' | 'quote' | 'closing';
  title: string;
  subtitle: string;
  bullets: string[];
  metrics: { label: string; value: string }[];
  quote: string;
  speakerNotes: string;
}

export interface PptDeckBlueprint {
  deckTitle: string;
  audience: string;
  theme: 'ocean' | 'slate' | 'alabaster' | 'teal';
  slides: PptSlide[];
}

export interface CreationRecord {
  id: string;
  type: 'image' | 'video' | 'ppt' | 'text' | 'code';
  title: string;
  prompt: string;
  createdAt: string;
  previewText?: string;
  dataUrl?: string;
  language?: string;
  slideCount?: number;
  durationSec?: number;
}

export type CustomPlanId = 'free' | 'custom';

export interface CustomServiceOffering {
  id: string;
  title: string;
  category: string;
  desc: string;
  deliverables: string[];
  serviceOption: string;
}

export interface CustomRequestRecord {
  id: string;
  planId?: CustomPlanId;
  serviceType: string;
  title: string;
  brief: string;
  timeline: string;
  contactEmail: string;
  contactPhone: string;
  status: 'Queued' | 'In Review';
  createdAt: string;
}

export interface EmoMessage {
  id: string;
  role: 'user' | 'emo';
  text: string;
  mood?: EmoMood;
  createdAt: string;
}
