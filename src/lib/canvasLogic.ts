import type { ControlWidget, WidgetColor, WidgetKind } from '../types/forge';

export interface PaletteItem {
  kind: WidgetKind;
  name: string;
  defaultLabel: string;
  shortDesc: string;
  defaultColor: WidgetColor;
  defaultCommandHint: string;
  width: number;
  height: number;
}

export const CANVAS_MIN_HEIGHT = 460;
export const WIDGET_EDGE_PADDING = 16;

export const WIDGET_PALETTE: PaletteItem[] = [
  {
    kind: 'button',
    name: 'Push Button',
    defaultLabel: 'Light ON',
    shortDesc: 'Send one command on tap',
    defaultColor: 'sky',
    defaultCommandHint: 'ON',
    width: 176,
    height: 112,
  },
  {
    kind: 'hold',
    name: 'Hold Button',
    defaultLabel: 'Horn',
    shortDesc: 'Press command, release command',
    defaultColor: 'amber',
    defaultCommandHint: 'H1 / H0',
    width: 176,
    height: 112,
  },
  {
    kind: 'toggle',
    name: 'Toggle Switch',
    defaultLabel: 'Relay',
    shortDesc: 'Flip between ON and OFF',
    defaultColor: 'teal',
    defaultCommandHint: '1 / 0',
    width: 184,
    height: 116,
  },
  {
    kind: 'dpad',
    name: 'Drive Pad',
    defaultLabel: 'Rover',
    shortDesc: 'Up, Down, Left, Right, Stop',
    defaultColor: 'indigo',
    defaultCommandHint: 'F / B / L / R / S',
    width: 240,
    height: 244,
  },
  {
    kind: 'slider',
    name: 'Speed Slider',
    defaultLabel: 'Speed',
    shortDesc: 'Send numeric range values',
    defaultColor: 'emerald',
    defaultCommandHint: 'PWM:{VALUE}',
    width: 256,
    height: 128,
  },
  {
    kind: 'stop',
    name: 'Stop Button',
    defaultLabel: 'Stop',
    shortDesc: 'Emergency stop command',
    defaultColor: 'rose',
    defaultCommandHint: 'S',
    width: 168,
    height: 112,
  },
];

export const WIDGET_COLOR_STYLES: Record<
  WidgetColor,
  {
    name: string;
    swatch: string;
    actionBtn: string;
    activeBtn: string;
    softBadge: string;
  }
> = {
  sky: {
    name: 'Sky',
    swatch: 'bg-[#0284C7]',
    actionBtn: 'bg-[#0284C7] hover:bg-[#0369A1] text-white',
    activeBtn: 'bg-[#075985] text-white',
    softBadge: 'bg-[#E0F2FE] text-[#0369A1]',
  },
  teal: {
    name: 'Teal',
    swatch: 'bg-[#0D9488]',
    actionBtn: 'bg-[#0D9488] hover:bg-[#0F766E] text-white',
    activeBtn: 'bg-[#115E59] text-white',
    softBadge: 'bg-[#CCFBF1] text-[#0F766E]',
  },
  emerald: {
    name: 'Green',
    swatch: 'bg-[#059669]',
    actionBtn: 'bg-[#059669] hover:bg-[#047857] text-white',
    activeBtn: 'bg-[#065F46] text-white',
    softBadge: 'bg-[#D1FAE5] text-[#047857]',
  },
  amber: {
    name: 'Amber',
    swatch: 'bg-[#D97706]',
    actionBtn: 'bg-[#D97706] hover:bg-[#B45309] text-white',
    activeBtn: 'bg-[#92400E] text-white',
    softBadge: 'bg-[#FEF3C7] text-[#B45309]',
  },
  rose: {
    name: 'Red',
    swatch: 'bg-[#E11D48]',
    actionBtn: 'bg-[#E11D48] hover:bg-[#BE123C] text-white',
    activeBtn: 'bg-[#9F1239] text-white',
    softBadge: 'bg-[#FFE4E6] text-[#BE123C]',
  },
  indigo: {
    name: 'Indigo',
    swatch: 'bg-[#4F46E5]',
    actionBtn: 'bg-[#4F46E5] hover:bg-[#4338CA] text-white',
    activeBtn: 'bg-[#3730A3] text-white',
    softBadge: 'bg-[#E0E7FF] text-[#4338CA]',
  },
  slate: {
    name: 'Slate',
    swatch: 'bg-[#334155]',
    actionBtn: 'bg-[#334155] hover:bg-[#1E293B] text-white',
    activeBtn: 'bg-[#0F172A] text-white',
    softBadge: 'bg-[#F1F5F9] text-[#334155]',
  },
};

export function getPaletteItem(kind: WidgetKind): PaletteItem {
  return WIDGET_PALETTE.find((item) => item.kind === kind) ?? WIDGET_PALETTE[0];
}

export function getWidgetDimensions(kind: WidgetKind): { width: number; height: number } {
  const item = getPaletteItem(kind);
  return { width: item.width, height: item.height };
}

export function clampCanvasPosition(
  x: number,
  y: number,
  canvasWidth: number,
  canvasHeight: number,
  widgetWidth: number,
  widgetHeight: number,
  padding: number = WIDGET_EDGE_PADDING
): { x: number; y: number } {
  const maxX = Math.max(padding, canvasWidth - widgetWidth - padding);
  const maxY = Math.max(padding, canvasHeight - widgetHeight - padding);
  const safeX = Number.isFinite(x) ? x : padding;
  const safeY = Number.isFinite(y) ? y : padding;
  return {
    x: Math.round(Math.min(maxX, Math.max(padding, safeX))),
    y: Math.round(Math.min(maxY, Math.max(padding, safeY))),
  };
}

export function getNextAutoPosition(
  existingCount: number,
  canvasWidth: number,
  canvasHeight: number,
  widgetWidth: number,
  widgetHeight: number
): { x: number; y: number } {
  const colStep = Math.max(200, widgetWidth + 24);
  const cols = Math.max(1, Math.floor((Math.max(canvasWidth, 320) - WIDGET_EDGE_PADDING * 2) / colStep));
  const col = existingCount % cols;
  const row = Math.floor(existingCount / cols);
  const rawX = WIDGET_EDGE_PADDING + col * colStep;
  const rawY = WIDGET_EDGE_PADDING + row * 144;
  return clampCanvasPosition(rawX, rawY, canvasWidth, Math.max(canvasHeight, rawY + widgetHeight + WIDGET_EDGE_PADDING), widgetWidth, widgetHeight);
}

export function createCanvasWidget(
  kind: WidgetKind,
  opts: {
    id: string;
    label?: string;
    x: number;
    y: number;
    canvasWidth: number;
    canvasHeight: number;
  }
): ControlWidget {
  const item = getPaletteItem(kind);
  const pos = clampCanvasPosition(
    opts.x,
    opts.y,
    opts.canvasWidth,
    opts.canvasHeight,
    item.width,
    item.height
  );
  const cleanLabel = (opts.label ?? '').trim().slice(0, 28) || item.defaultLabel;

  const base: ControlWidget = {
    id: opts.id,
    kind,
    label: cleanLabel,
    color: item.defaultColor,
    span: kind === 'dpad' || kind === 'slider' ? 2 : 1,
    x: pos.x,
    y: pos.y,
  };

  switch (kind) {
    case 'button':
      return { ...base, pressMessage: 'ON' };
    case 'hold':
      return { ...base, pressMessage: 'H1', releaseMessage: 'H0' };
    case 'toggle':
      return {
        ...base,
        onLabel: 'ON',
        offLabel: 'OFF',
        onMessage: '1',
        offMessage: '0',
      };
    case 'dpad':
      return {
        ...base,
        upMessage: 'F',
        downMessage: 'B',
        leftMessage: 'L',
        rightMessage: 'R',
        stopMessage: 'S',
      };
    case 'slider':
      return {
        ...base,
        min: 0,
        max: 255,
        step: 5,
        defaultValue: 120,
        unit: '',
        messageTemplate: 'PWM:{VALUE}',
      };
    case 'stop':
      return { ...base, pressMessage: 'S' };
  }
}

export function formatSliderCommand(widget: ControlWidget, value: number): string {
  const tpl = (widget.messageTemplate ?? 'VAL:{VALUE}').trim() || 'VAL:{VALUE}';
  if (tpl.includes('{VALUE}')) {
    return tpl.replaceAll('{VALUE}', String(value));
  }
  return `${tpl}${value}`;
}

export function sanitizeCommandText(raw?: string, fallback: string = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.replace(/[\r\n]/g, '').trim().slice(0, 64);
}

export function summarizeWidgetCommand(widget: ControlWidget): string {
  switch (widget.kind) {
    case 'button':
    case 'stop':
      return widget.pressMessage?.trim() || '—';
    case 'hold':
      return `${widget.pressMessage?.trim() || '—'} / ${widget.releaseMessage?.trim() || 'none'}`;
    case 'toggle':
      return `${widget.onMessage?.trim() || '1'} · ${widget.offMessage?.trim() || '0'}`;
    case 'dpad':
      return `${widget.upMessage || 'F'} ${widget.downMessage || 'B'} ${widget.leftMessage || 'L'} ${widget.rightMessage || 'R'} · ${widget.stopMessage || 'S'}`;
    case 'slider':
      return widget.messageTemplate?.trim() || 'PWM:{VALUE}';
  }
}

export function extractCommandsFromWidgets(widgets: ControlWidget[]): string[] {
  const cmds = new Set<string>();
  for (const w of widgets) {
    if (w.kind === 'button' || w.kind === 'stop') {
      if (w.pressMessage?.trim()) cmds.add(w.pressMessage.trim());
    } else if (w.kind === 'hold') {
      if (w.pressMessage?.trim()) cmds.add(w.pressMessage.trim());
      if (w.releaseMessage?.trim()) cmds.add(w.releaseMessage.trim());
    } else if (w.kind === 'toggle') {
      if (w.onMessage?.trim()) cmds.add(w.onMessage.trim());
      if (w.offMessage?.trim()) cmds.add(w.offMessage.trim());
    } else if (w.kind === 'dpad') {
      [w.upMessage, w.downMessage, w.leftMessage, w.rightMessage, w.stopMessage].forEach((m) => {
        if (m?.trim()) cmds.add(m.trim());
      });
    }
  }
  return Array.from(cmds);
}

export function generateBleSketch(deviceName: string, widgets: ControlWidget[]): string {
  const commands = extractCommandsFromWidgets(widgets);
  const sliders = widgets.filter((w) => w.kind === 'slider');

  const safeName = deviceName.replace(/"/g, '\\"') || 'Forge-BLE';
  const blocks = commands
    .map((cmd, idx) => {
      const safe = cmd.replace(/"/g, '\\"');
      return `  ${idx === 0 ? 'if' : 'else if'} (cmd == "${safe}") {\n    // Action for "${safe}"\n    Serial.println("OK:${safe}");\n  }`;
    })
    .join('\n');

  const sliderBlocks = sliders
    .map((w) => {
      const tpl = w.messageTemplate || 'PWM:{VALUE}';
      const prefix = tpl.split('{VALUE}')[0] || '';
      if (!prefix) return '';
      const safePrefix = prefix.replace(/"/g, '\\"');
      return `  else if (cmd.startsWith("${safePrefix}")) {\n    int val = cmd.substring(${prefix.length}).toInt();\n    // Use val (${w.min ?? 0}..${w.max ?? 255}) for ${w.label}\n    Serial.print("SET:"); Serial.println(val);\n  }`;
    })
    .filter(Boolean)
    .join('\n');

  return `// Forge Bluetooth Command Panel — Arduino / HM-10 BLE Sketch
// Device: ${safeName}
// Pairs with Forge's drag-and-drop canvas commands (HM-10 0xFFE0 / 0xFFE1 at 9600 baud)

String cmd = "";

void setup() {
  Serial.begin(9600);
  Serial.println("Forge ready: ${safeName}");
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\\n' || c == '\\r') {
      cmd.trim();
      if (cmd.length() > 0) {
        handleCommand(cmd);
        cmd = "";
      }
    } else {
      cmd += c;
    }
  }
}

void handleCommand(String cmd) {
${blocks || '  // Drag buttons onto the Forge canvas to generate handlers.'}
${sliderBlocks}
}`;
}
