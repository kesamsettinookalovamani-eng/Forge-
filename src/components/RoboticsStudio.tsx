import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bluetooth,
  Check,
  Code2,
  Copy,
  Download,
  Gamepad2,
  Layers,
  Pencil,
  Play,
  Plus,
  Power,
  Save,
  Send,
  SlidersHorizontal,
  Square,
  Trash2,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import { DEFAULT_CONTROL_PROJECTS } from '../lib/controlPresets';
import {
  connectBleUart,
  connectHttpEndpoint,
  connectSerial,
  connectWebSocket,
  generateArduinoSketch,
  generateEsp32Sketch,
  isBluetoothSupported,
  isSerialSupported,
  type HardwareHandle,
} from '../lib/hardwareLink';
import type {
  ConnectionMode,
  ControlProject,
  ControlWidget,
  EmoMood,
  LineEnding,
  SerialLogEntry,
  WidgetColor,
  WidgetKind,
} from '../types/forge';

const STORAGE_KEY = 'forge_robotics_projects_v1';

const COLOR_STYLES: Record<
  WidgetColor,
  { solid: string; hover: string; soft: string; text: string; ring: string; swatch: string }
> = {
  sky: {
    solid: 'bg-[#0284C7] text-white',
    hover: 'hover:bg-[#0369A1]',
    soft: 'bg-[#E0F2FE] text-[#0369A1]',
    text: 'text-[#0284C7]',
    ring: 'ring-[#0284C7]',
    swatch: 'bg-[#0284C7]',
  },
  teal: {
    solid: 'bg-[#0D9488] text-white',
    hover: 'hover:bg-[#0F766E]',
    soft: 'bg-[#CCFBF1] text-[#0F766E]',
    text: 'text-[#0D9488]',
    ring: 'ring-[#0D9488]',
    swatch: 'bg-[#0D9488]',
  },
  emerald: {
    solid: 'bg-[#059669] text-white',
    hover: 'hover:bg-[#047857]',
    soft: 'bg-[#D1FAE5] text-[#047857]',
    text: 'text-[#059669]',
    ring: 'ring-[#059669]',
    swatch: 'bg-[#059669]',
  },
  amber: {
    solid: 'bg-[#D97706] text-white',
    hover: 'hover:bg-[#B45309]',
    soft: 'bg-[#FEF3C7] text-[#B45309]',
    text: 'text-[#D97706]',
    ring: 'ring-[#D97706]',
    swatch: 'bg-[#D97706]',
  },
  rose: {
    solid: 'bg-[#E11D48] text-white',
    hover: 'hover:bg-[#BE123C]',
    soft: 'bg-[#FFE4E6] text-[#BE123C]',
    text: 'text-[#E11D48]',
    ring: 'ring-[#E11D48]',
    swatch: 'bg-[#E11D48]',
  },
  indigo: {
    solid: 'bg-[#4F46E5] text-white',
    hover: 'hover:bg-[#4338CA]',
    soft: 'bg-[#E0E7FF] text-[#4338CA]',
    text: 'text-[#4F46E5]',
    ring: 'ring-[#4F46E5]',
    swatch: 'bg-[#4F46E5]',
  },
  slate: {
    solid: 'bg-[#334155] text-white',
    hover: 'hover:bg-[#1E293B]',
    soft: 'bg-[#E2E8F0] text-[#334155]',
    text: 'text-[#334155]',
    ring: 'ring-[#334155]',
    swatch: 'bg-[#334155]',
  },
};

const COLOR_KEYS: WidgetColor[] = ['sky', 'teal', 'emerald', 'amber', 'rose', 'indigo', 'slate'];

const CONNECTION_META: Array<{
  id: ConnectionMode;
  label: string;
  hint: string;
  icon: typeof Wifi;
}> = [
  { id: 'sim', label: 'Test Mode', hint: 'Instant virtual loopback (no hardware needed)', icon: Gamepad2 },
  { id: 'serial', label: 'HC-05 / Serial', hint: 'USB Arduino or paired HC-05 COM port', icon: Usb },
  { id: 'bt-ble', label: 'Bluetooth BLE', hint: 'HM-10, AT-09, or ESP32 BLE UART', icon: Bluetooth },
  { id: 'wifi-ws', label: 'Wi-Fi WebSocket', hint: 'ESP32 / ESP8266 ws:// socket', icon: Wifi },
  { id: 'wifi-http', label: 'Wi-Fi HTTP', hint: 'ESP32 / ESP8266 REST URL', icon: Layers },
];

function nowStamp(): string {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function makeDefaultWidget(kind: WidgetKind): ControlWidget {
  const id = `w_${crypto.randomUUID().slice(0, 8)}`;
  switch (kind) {
    case 'dpad':
      return {
        id,
        kind: 'dpad',
        label: 'Main Drive Controller',
        color: 'sky',
        span: 2,
        upMessage: 'F',
        downMessage: 'B',
        leftMessage: 'L',
        rightMessage: 'R',
        stopMessage: 'S',
      };
    case 'toggle':
      return {
        id,
        kind: 'toggle',
        label: 'LED Switch',
        color: 'amber',
        span: 1,
        onMessage: 'LED_ON',
        offMessage: 'LED_OFF',
        onLabel: 'ON',
        offLabel: 'OFF',
      };
    case 'slider':
      return {
        id,
        kind: 'slider',
        label: 'Speed Slider',
        color: 'teal',
        span: 2,
        min: 0,
        max: 255,
        step: 5,
        defaultValue: 150,
        unit: '',
        messageTemplate: 'PWM:{VALUE}',
      };
    case 'button':
    default:
      return {
        id,
        kind: 'button',
        label: 'Action Button',
        color: 'sky',
        span: 1,
        pressMessage: 'CMD1',
        releaseMessage: '',
      };
  }
}

interface RoboticsStudioProps {
  onEmoReact: (mood: EmoMood) => void;
}

export function RoboticsStudio({ onEmoReact }: RoboticsStudioProps) {
  const [projects, setProjects] = useState<ControlProject[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_CONTROL_PROJECTS;
  });

  const [activeId, setActiveId] = useState<string>(() => projects[0]?.id || DEFAULT_CONTROL_PROJECTS[0].id);
  const [panelMode, setPanelMode] = useState<'run' | 'edit'>('run');
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState('');

  // Hardware connection state
  const handleRef = useRef<HardwareHandle | null>(null);
  const [connStatus, setConnStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [connLabel, setConnLabel] = useState('');
  const [connError, setConnError] = useState('');

  // Interactive widget runtime states
  const [toggleStates, setToggleStates] = useState<Record<string, boolean>>({});
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [activePressKey, setActivePressKey] = useState<string | null>(null);
  const sliderSendTimerRef = useRef<Record<string, number>>({});

  // Serial monitor log
  const [logs, setLogs] = useState<SerialLogEntry[]>([
    {
      id: 'init',
      dir: 'sys',
      text: 'Choose Test Mode, HC-05 / Serial, Bluetooth BLE, or ESP Wi-Fi and press Connect.',
      time: nowStamp(),
    },
  ]);
  const [manualMsg, setManualMsg] = useState('');
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Modals
  const [sketchOpen, setSketchOpen] = useState(false);
  const [sketchTab, setSketchTab] = useState<'arduino' | 'esp32'>('arduino');
  const [copiedSketch, setCopiedSketch] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjBoard, setNewProjBoard] = useState<ControlProject['board']>('Arduino + HC-05');
  const [newProjConn, setNewProjConn] = useState<ConnectionMode>('serial');

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeId) || projects[0],
    [projects, activeId]
  );

  const selectedWidget = useMemo(
    () => activeProject.widgets.find((w) => w.id === selectedWidgetId) || null,
    [activeProject, selectedWidgetId]
  );

  // Auto-persist projects in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // quota guard
    }
  }, [projects]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Cleanup connection on unmount
  useEffect(() => {
    return () => {
      if (handleRef.current) {
        void handleRef.current.disconnect();
      }
    };
  }, []);

  const appendLog = useCallback((dir: SerialLogEntry['dir'], text: string) => {
    setLogs((prev) =>
      [...prev, { id: crypto.randomUUID(), dir, text, time: nowStamp() }].slice(-120)
    );
  }, []);

  const updateProject = useCallback(
    (updater: (p: ControlProject) => ControlProject) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProject.id]
  );

  const handleSaveSnapshot = () => {
    updateProject((p) => p);
    setSaveNotice('Saved!');
    onEmoReact('celebrating');
    window.setTimeout(() => {
      setSaveNotice('');
      onEmoReact('happy');
    }, 1800);
    appendLog('sys', `Saved "${activeProject.name}" (${activeProject.widgets.length} controls).`);
  };

  const handleDisconnect = useCallback(async () => {
    const h = handleRef.current;
    handleRef.current = null;
    if (h) {
      await h.disconnect();
    }
    setConnStatus('disconnected');
    setConnLabel('');
  }, []);

  const handleConnect = async () => {
    setConnError('');
    if (connStatus === 'connected') {
      await handleDisconnect();
      appendLog('sys', 'Disconnected.');
      return;
    }

    const mode = activeProject.connectionMode;
    setConnStatus('connecting');

    const onReceive = (text: string) => appendLog('rx', text);
    const onClose = () => {
      handleRef.current = null;
      setConnStatus('disconnected');
      setConnLabel('');
    };

    try {
      let handle: HardwareHandle;
      if (mode === 'sim') {
        handle = {
          mode: 'sim',
          label: 'Virtual Bench (Test Mode)',
          async send(rawMessage: string) {
            // Instant realistic echo simulating Arduino/ESP response
            window.setTimeout(() => {
              onReceive(`ACK:${rawMessage}`);
            }, 90);
          },
          async disconnect() {
            onClose();
          },
        };
      } else if (mode === 'serial') {
        handle = await connectSerial(activeProject.baudRate, onReceive, onClose);
      } else if (mode === 'bt-ble') {
        handle = await connectBleUart(onReceive, onClose);
      } else if (mode === 'wifi-ws') {
        handle = await connectWebSocket(activeProject.wsUrl, onReceive, onClose);
      } else {
        handle = connectHttpEndpoint(activeProject.httpUrl, activeProject.httpMethod, onReceive, onClose);
      }

      handleRef.current = handle;
      setConnStatus('connected');
      setConnLabel(handle.label);
      appendLog('sys', `Connected: ${handle.label}`);
      onEmoReact('celebrating');
      window.setTimeout(() => onEmoReact('happy'), 2200);
    } catch (err) {
      setConnStatus('disconnected');
      setConnLabel('');
      const msg = err instanceof Error ? err.message : 'Failed to connect.';
      setConnError(msg);
      appendLog('sys', `Error: ${msg}`);
      onEmoReact('curious');
    }
  };

  const sendCommand = useCallback(
    async (raw: string, sourceLabel?: string) => {
      const clean = raw.trim();
      if (!clean) return;
      if (!handleRef.current || connStatus !== 'connected') {
        setConnError('Connect first (or pick Test Mode) to send commands.');
        appendLog('sys', `Not connected — would send "${clean}"${sourceLabel ? ` (${sourceLabel})` : ''}`);
        return;
      }
      setConnError('');
      appendLog('tx', sourceLabel ? `${clean}  (${sourceLabel})` : clean);
      try {
        await handleRef.current.send(clean, activeProject.lineEnding);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Send failed.';
        setConnError(msg);
        appendLog('sys', `Send error: ${msg}`);
      }
    },
    [connStatus, activeProject.lineEnding, appendLog]
  );

  const handleAddWidget = (kind: WidgetKind) => {
    const widget = makeDefaultWidget(kind);
    updateProject((p) => ({ ...p, widgets: [...p.widgets, widget] }));
    setSelectedWidgetId(widget.id);
    setPanelMode('edit');
  };

  const handleUpdateWidget = (id: string, patch: Partial<ControlWidget>) => {
    updateProject((p) => ({
      ...p,
      widgets: p.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const handleDeleteWidget = (id: string) => {
    updateProject((p) => ({
      ...p,
      widgets: p.widgets.filter((w) => w.id !== id),
    }));
    if (selectedWidgetId === id) setSelectedWidgetId(null);
  };

  const handleDuplicateWidget = (widget: ControlWidget) => {
    const copy: ControlWidget = {
      ...widget,
      id: `w_${crypto.randomUUID().slice(0, 8)}`,
      label: `${widget.label} Copy`,
    };
    updateProject((p) => ({ ...p, widgets: [...p.widgets, copy] }));
    setSelectedWidgetId(copy.id);
  };

  const handleMoveWidget = (id: string, delta: -1 | 1) => {
    updateProject((p) => {
      const idx = p.widgets.findIndex((w) => w.id === id);
      const next = idx + delta;
      if (idx < 0 || next < 0 || next >= p.widgets.length) return p;
      const arr = [...p.widgets];
      const [item] = arr.splice(idx, 1);
      arr.splice(next, 0, item);
      return { ...p, widgets: arr };
    });
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjName.trim() || `Project ${projects.length + 1}`;
    const created: ControlProject = {
      id: `proj_${crypto.randomUUID().slice(0, 8)}`,
      name: trimmed,
      board: newProjBoard,
      description: 'Custom wireless command panel built with Forge.',
      connectionMode: newProjConn,
      baudRate: newProjConn === 'serial' ? 9600 : 115200,
      wsUrl: 'ws://192.168.4.1:81/',
      httpUrl: 'http://192.168.4.1/cmd?msg={MSG}',
      httpMethod: 'GET',
      lineEnding: 'lf',
      widgets: [makeDefaultWidget('dpad'), makeDefaultWidget('button')],
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSelectedWidgetId(created.widgets[0].id);
    setPanelMode('edit');
    setNewProjName('');
    setNewProjectOpen(false);
    appendLog('sys', `Created new project "${trimmed}".`);
  };

  const handleDeleteProject = () => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== activeProject.id);
    setProjects(remaining);
    setActiveId(remaining[0].id);
    setSelectedWidgetId(null);
    appendLog('sys', `Deleted "${activeProject.name}".`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeProject, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sketchCode = useMemo(
    () =>
      sketchTab === 'arduino'
        ? generateArduinoSketch(activeProject)
        : generateEsp32Sketch(activeProject),
    [activeProject, sketchTab]
  );

  const handleCopySketch = async () => {
    try {
      await navigator.clipboard.writeText(sketchCode);
      setCopiedSketch(true);
      window.setTimeout(() => setCopiedSketch(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSliderInput = (w: ControlWidget, value: number) => {
    setSliderValues((prev) => ({ ...prev, [w.id]: value }));
    if (sliderSendTimerRef.current[w.id]) {
      window.clearTimeout(sliderSendTimerRef.current[w.id]);
    }
    sliderSendTimerRef.current[w.id] = window.setTimeout(() => {
      const msg = (w.messageTemplate || 'VAL:{VALUE}').replace('{VALUE}', String(value));
      void sendCommand(msg, w.label);
    }, 90);
  };

  const renderWidgetCard = (w: ControlWidget, index: number) => {
    const palette = COLOR_STYLES[w.color] || COLOR_STYLES.sky;
    const isSelected = panelMode === 'edit' && selectedWidgetId === w.id;
    const isOn = Boolean(toggleStates[w.id]);
    const sVal = sliderValues[w.id] ?? w.defaultValue ?? w.min ?? 0;

    return (
      <div
        key={w.id}
        onClick={() => {
          if (panelMode === 'edit') setSelectedWidgetId(w.id);
        }}
        className={`relative rounded-2xl bg-white/95 border p-4 sm:p-5 transition-all shadow-sm ${
          w.span === 2 ? 'sm:col-span-2' : 'sm:col-span-1'
        } ${
          isSelected
            ? `border-transparent ring-2 ${palette.ring}`
            : 'border-[#E2E8F0] hover:border-[#94A3B8]'
        } ${panelMode === 'edit' ? 'cursor-pointer' : ''}`}
      >
        {/* Top Row: Label + Edit controls */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h4 className="font-display text-sm sm:text-base font-semibold text-[#0F172A] truncate">
              {w.label}
            </h4>
            <p className="text-[11px] text-[#64748B] capitalize">{w.kind === 'dpad' ? 'Main Controller' : w.kind}</p>
          </div>
          {panelMode === 'edit' && (
            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => handleMoveWidget(w.id, -1)}
                disabled={index === 0}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                title="Move earlier"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleMoveWidget(w.id, 1)}
                disabled={index === activeProject.widgets.length - 1}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30 cursor-pointer"
                title="Move later"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDuplicateWidget(w)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                title="Duplicate"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteWidget(w.id)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                title="Delete"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Widget Body */}
        {w.kind === 'button' && (
          <button
            type="button"
            disabled={panelMode === 'edit'}
            onPointerDown={() => {
              if (panelMode === 'edit') return;
              setActivePressKey(w.id);
              void sendCommand(w.pressMessage || 'BTN', w.label);
            }}
            onPointerUp={() => {
              if (panelMode === 'edit') return;
              setActivePressKey(null);
              if (w.releaseMessage?.trim()) {
                void sendCommand(w.releaseMessage, `${w.label} release`);
              }
            }}
            onPointerLeave={() => {
              if (activePressKey === w.id) setActivePressKey(null);
            }}
            className={`w-full py-5 rounded-xl font-semibold text-sm flex flex-col items-center justify-center gap-1 transition-transform active:scale-[0.97] cursor-pointer disabled:opacity-90 ${palette.solid} ${palette.hover}`}
          >
            <span className="text-base">{w.label}</span>
            <span className="font-mono text-[11px] opacity-85">
              TX: {w.pressMessage || '(unset)'}
              {w.releaseMessage ? ` / rel: ${w.releaseMessage}` : ''}
            </span>
          </button>
        )}

        {w.kind === 'toggle' && (
          <button
            type="button"
            disabled={panelMode === 'edit'}
            onClick={() => {
              if (panelMode === 'edit') return;
              const next = !isOn;
              setToggleStates((prev) => ({ ...prev, [w.id]: next }));
              void sendCommand(
                next ? w.onMessage || 'ON' : w.offMessage || 'OFF',
                `${w.label} ${next ? 'ON' : 'OFF'}`
              );
            }}
            className={`w-full flex items-center justify-between px-4 py-4 rounded-xl border transition-all cursor-pointer disabled:opacity-90 ${
              isOn
                ? `${palette.solid} border-transparent`
                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
            }`}
          >
            <div className="flex items-center gap-3 text-left">
              <Power className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  {isOn ? w.onLabel || 'ON' : w.offLabel || 'OFF'}
                </p>
                <p className="font-mono text-[11px] opacity-80">
                  TX: {isOn ? w.onMessage || 'ON' : w.offMessage || 'OFF'}
                </p>
              </div>
            </div>
            <span
              className={`w-11 h-6 rounded-full relative transition-colors ${
                isOn ? 'bg-white/30' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
                  isOn ? 'left-6' : 'left-1'
                }`}
              />
            </span>
          </button>
        )}

        {w.kind === 'slider' && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-baseline justify-between">
              <span className={`font-mono text-2xl font-bold tabular-nums ${palette.text}`}>
                {sVal}
                {w.unit || ''}
              </span>
              <span className="font-mono text-[11px] text-[#64748B]">
                TX: {(w.messageTemplate || 'VAL:{VALUE}').replace('{VALUE}', String(sVal))}
              </span>
            </div>
            <input
              type="range"
              disabled={panelMode === 'edit'}
              min={w.min ?? 0}
              max={w.max ?? 255}
              step={w.step ?? 1}
              value={sVal}
              onChange={(e) => handleSliderInput(w, Number(e.target.value))}
              className="w-full h-2.5 rounded-lg bg-[#E2E8F0] accent-[#0284C7] cursor-pointer disabled:opacity-70"
            />
            <div className="flex justify-between text-[10px] font-mono text-[#64748B] tabular-nums">
              <span>{w.min ?? 0}{w.unit || ''}</span>
              <span>{w.max ?? 255}{w.unit || ''}</span>
            </div>
          </div>
        )}

        {w.kind === 'dpad' && (
          <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto py-1">
            <div />
            <button
              type="button"
              disabled={panelMode === 'edit'}
              onPointerDown={() => {
                if (panelMode === 'edit') return;
                void sendCommand(w.upMessage || 'F', 'Forward');
              }}
              onPointerUp={() => {
                if (panelMode === 'edit') return;
                if (w.stopMessage?.trim()) void sendCommand(w.stopMessage, 'Stop');
              }}
              className={`h-16 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-90 ${palette.solid} ${palette.hover}`}
            >
              <ArrowUp className="w-5 h-5" />
              <span className="font-mono text-[10px] opacity-90">{w.upMessage || 'F'}</span>
            </button>
            <div />

            <button
              type="button"
              disabled={panelMode === 'edit'}
              onPointerDown={() => {
                if (panelMode === 'edit') return;
                void sendCommand(w.leftMessage || 'L', 'Left');
              }}
              onPointerUp={() => {
                if (panelMode === 'edit') return;
                if (w.stopMessage?.trim()) void sendCommand(w.stopMessage, 'Stop');
              }}
              className={`h-16 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-90 ${palette.solid} ${palette.hover}`}
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="font-mono text-[10px] opacity-90">{w.leftMessage || 'L'}</span>
            </button>

            <button
              type="button"
              disabled={panelMode === 'edit'}
              onClick={() => {
                if (panelMode === 'edit') return;
                void sendCommand(w.stopMessage || 'S', 'Stop');
              }}
              className="h-16 rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] text-white flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-90"
            >
              <Square className="w-4 h-4 fill-current" />
              <span className="font-mono text-[10px] opacity-90">{w.stopMessage || 'S'}</span>
            </button>

            <button
              type="button"
              disabled={panelMode === 'edit'}
              onPointerDown={() => {
                if (panelMode === 'edit') return;
                void sendCommand(w.rightMessage || 'R', 'Right');
              }}
              onPointerUp={() => {
                if (panelMode === 'edit') return;
                if (w.stopMessage?.trim()) void sendCommand(w.stopMessage, 'Stop');
              }}
              className={`h-16 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-90 ${palette.solid} ${palette.hover}`}
            >
              <ArrowRight className="w-5 h-5" />
              <span className="font-mono text-[10px] opacity-90">{w.rightMessage || 'R'}</span>
            </button>

            <div />
            <button
              type="button"
              disabled={panelMode === 'edit'}
              onPointerDown={() => {
                if (panelMode === 'edit') return;
                void sendCommand(w.downMessage || 'B', 'Back');
              }}
              onPointerUp={() => {
                if (panelMode === 'edit') return;
                if (w.stopMessage?.trim()) void sendCommand(w.stopMessage, 'Stop');
              }}
              className={`h-16 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-90 ${palette.solid} ${palette.hover}`}
            >
              <ArrowDown className="w-5 h-5" />
              <span className="font-mono text-[10px] opacity-90">{w.downMessage || 'B'}</span>
            </button>
            <div />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Studio Heading + Project Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            Wireless Command Panel
          </h2>
          <p className="mt-1 text-sm text-sky-50/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.4)]">
            Build custom Blynk-style controllers for Arduino (HC-05 Bluetooth) and ESP32/ESP8266 (Wi-Fi), edit each button&apos;s message, and save per project.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeProject.id}
            onChange={async (e) => {
              if (connStatus === 'connected') await handleDisconnect();
              setActiveId(e.target.value);
              setSelectedWidgetId(null);
            }}
            className="rounded-xl bg-white border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm font-semibold text-[#0F172A] focus:border-[#0284C7] focus:outline-none cursor-pointer"
            aria-label="Select saved project"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setNewProjectOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-sky-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#0284C7]" />
            New project
          </button>

          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
          >
            {saveNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saveNotice || 'Save'}
          </button>

          <button
            type="button"
            onClick={() => setSketchOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
          >
            <Code2 className="w-4 h-4 text-[#38BDF8]" />
            Arduino / ESP Code
          </button>
        </div>
      </div>

      {/* Hardware Connection Bar */}
      <div className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CONNECTION_META.map((m) => {
              const Icon = m.icon;
              const active = activeProject.connectionMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={connStatus === 'connected'}
                  onClick={() => {
                    setConnError('');
                    updateProject((p) => ({ ...p, connectionMode: m.id }));
                  }}
                  title={m.hint}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                    active
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E0F2FE] hover:text-[#0369A1]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 p-1 rounded-xl bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setPanelMode('run')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                panelMode === 'run' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <Play className="w-3.5 h-3.5 text-[#0284C7]" />
              Control
            </button>
            <button
              type="button"
              onClick={() => {
                setPanelMode('edit');
                if (!selectedWidgetId && activeProject.widgets[0]) {
                  setSelectedWidgetId(activeProject.widgets[0].id);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                panelMode === 'edit' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5 text-[#0284C7]" />
              Edit Buttons
            </button>
          </div>
        </div>

        {/* Mode-specific settings + Connect CTA */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {activeProject.connectionMode === 'serial' && (
            <label className="flex items-center gap-2 text-xs text-[#475569]">
              <span>Baud:</span>
              <select
                value={activeProject.baudRate}
                disabled={connStatus === 'connected'}
                onChange={(e) => updateProject((p) => ({ ...p, baudRate: Number(e.target.value) }))}
                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A] bg-white"
              >
                {[9600, 19200, 38400, 57600, 115200].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          )}

          {activeProject.connectionMode === 'wifi-ws' && (
            <input
              type="text"
              value={activeProject.wsUrl}
              disabled={connStatus === 'connected'}
              onChange={(e) => updateProject((p) => ({ ...p, wsUrl: e.target.value }))}
              placeholder="ws://192.168.4.1:81/"
              className="flex-1 min-w-[210px] rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono text-[#0F172A] bg-white focus:border-[#0284C7] focus:outline-none"
            />
          )}

          {activeProject.connectionMode === 'wifi-http' && (
            <>
              <select
                value={activeProject.httpMethod}
                disabled={connStatus === 'connected'}
                onChange={(e) =>
                  updateProject((p) => ({ ...p, httpMethod: e.target.value as 'GET' | 'POST' }))
                }
                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A] bg-white"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
              <input
                type="text"
                value={activeProject.httpUrl}
                disabled={connStatus === 'connected'}
                onChange={(e) => updateProject((p) => ({ ...p, httpUrl: e.target.value }))}
                placeholder="http://192.168.4.1/cmd?msg={MSG}"
                className="flex-1 min-w-[220px] rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono text-[#0F172A] bg-white focus:border-[#0284C7] focus:outline-none"
              />
            </>
          )}

          <label className="flex items-center gap-2 text-xs text-[#475569]">
            <span>Ending:</span>
            <select
              value={activeProject.lineEnding}
              onChange={(e) =>
                updateProject((p) => ({ ...p, lineEnding: e.target.value as LineEnding }))
              }
              className="rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs font-mono text-[#0F172A] bg-white"
            >
              <option value="lf">LF (\n)</option>
              <option value="crlf">CRLF (\r\n)</option>
              <option value="cr">CR (\r)</option>
              <option value="none">None</option>
            </select>
          </label>

          <button
            type="button"
            onClick={handleConnect}
            disabled={connStatus === 'connecting'}
            className={`ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              connStatus === 'connected'
                ? 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
                : 'bg-[#059669] text-white hover:bg-[#047857]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connStatus === 'connected' ? 'bg-white animate-pulse' : 'bg-white/80'
              }`}
            />
            {connStatus === 'connecting'
              ? 'Connecting…'
              : connStatus === 'connected'
              ? 'Disconnect'
              : 'Connect'}
          </button>
        </div>

        {/* Helpful live status & browser hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
          <span>
            {connStatus === 'connected'
              ? `Connected to ${connLabel}`
              : activeProject.connectionMode === 'serial'
              ? isSerialSupported()
                ? 'Pair your HC-05 module in system Bluetooth settings, then click Connect and pick its COM/Serial port.'
                : 'Web Serial requires Chrome or Edge on desktop — use Test Mode here to design and test buttons.'
              : activeProject.connectionMode === 'bt-ble'
              ? isBluetoothSupported()
                ? 'Supports HM-10 / AT-09 (FFE0) and ESP32 Nordic UART BLE modules.'
                : 'Web Bluetooth requires Chrome/Edge over HTTPS — use Test Mode to preview.'
              : activeProject.connectionMode === 'sim'
              ? 'Test Mode simulates an Arduino/ESP receiving every button message instantaneously.'
              : 'Make sure your ESP board is reachable on Wi-Fi and echoes CORS headers for HTTP mode.'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 text-[#0284C7] hover:underline cursor-pointer"
            >
              <Download className="w-3 h-3" /> Export JSON
            </button>
            {projects.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteProject}
                className="text-[#DC2626] hover:underline cursor-pointer"
              >
                Delete project
              </button>
            )}
          </div>
        </div>

        {connError && (
          <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">
            {connError}
          </p>
        )}
      </div>

      {/* Command Panel Grid + Inspector / Live Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Designable Button Surface */}
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {activeProject.widgets.map((w, idx) => renderWidgetCard(w, idx))}
          </div>

          {activeProject.widgets.length === 0 && (
            <div className="bg-white/90 rounded-2xl border border-dashed border-[#94A3B8] p-8 text-center">
              <p className="text-sm font-medium text-[#0F172A]">No controls added yet</p>
              <p className="text-xs text-[#475569] mt-1">
                Add a main D-Pad controller, button, toggle, or slider below to build your command panel.
              </p>
            </div>
          )}

          {/* Add Controls Bar */}
          <div className="bg-white/92 backdrop-blur-md border border-white/70 rounded-2xl p-4 flex flex-wrap items-center gap-2 shadow-sm">
            <span className="text-xs font-semibold text-[#0F172A] mr-1">Add control:</span>
            <button
              type="button"
              onClick={() => handleAddWidget('dpad')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" /> Main D-Pad
            </button>
            <button
              type="button"
              onClick={() => handleAddWidget('button')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Button
            </button>
            <button
              type="button"
              onClick={() => handleAddWidget('toggle')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" /> Toggle Switch
            </button>
            <button
              type="button"
              onClick={() => handleAddWidget('slider')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Slider / PWM
            </button>
          </div>
        </div>

        {/* Right: Widget Message Inspector (in Edit mode) + Live Serial Monitor */}
        <div className="lg:col-span-4 space-y-4">
          {panelMode === 'edit' && (
            <div className="bg-white/95 backdrop-blur-md border border-white/70 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {selectedWidget ? 'Edit Control Message' : 'Select a control'}
                </h3>
                {selectedWidget && (
                  <span className="text-[11px] font-medium text-[#0284C7] capitalize">
                    {selectedWidget.kind}
                  </span>
                )}
              </div>

              {!selectedWidget ? (
                <p className="text-xs text-[#64748B]">
                  Click any button, switch, slider, or D-Pad on the left to customize its label, color, and the exact message sent to your Arduino/ESP.
                </p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      Control label
                    </label>
                    <input
                      type="text"
                      value={selectedWidget.label}
                      onChange={(e) => handleUpdateWidget(selectedWidget.id, { label: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>

                  {/* Color & Width */}
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[11px] font-medium text-[#475569] mb-1">Color</span>
                      <div className="flex items-center gap-1.5">
                        {COLOR_KEYS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleUpdateWidget(selectedWidget.id, { color: c })}
                            className={`w-5 h-5 rounded-full cursor-pointer ${COLOR_STYLES[c].swatch} ${
                              selectedWidget.color === c ? 'ring-2 ring-offset-1 ring-[#0F172A]' : ''
                            }`}
                            aria-label={`Set color ${c}`}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-medium text-[#475569] mb-1">Width</span>
                      <div className="flex rounded-lg bg-[#F1F5F9] p-0.5 text-[11px]">
                        {[1, 2].map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => handleUpdateWidget(selectedWidget.id, { span: sp as 1 | 2 })}
                            className={`px-2 py-1 rounded-md cursor-pointer ${
                              selectedWidget.span === sp ? 'bg-white font-semibold shadow-xs' : 'text-[#475569]'
                            }`}
                          >
                            {sp === 1 ? 'Half' : 'Full'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Kind-specific exact message fields */}
                  {selectedWidget.kind === 'button' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569] mb-1">
                          Message on Press (TX)
                        </label>
                        <input
                          type="text"
                          value={selectedWidget.pressMessage || ''}
                          onChange={(e) =>
                            handleUpdateWidget(selectedWidget.id, { pressMessage: e.target.value })
                          }
                          placeholder="e.g. F, H1, LED_ON"
                          className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569] mb-1">
                          Message on Release (optional)
                        </label>
                        <input
                          type="text"
                          value={selectedWidget.releaseMessage || ''}
                          onChange={(e) =>
                            handleUpdateWidget(selectedWidget.id, { releaseMessage: e.target.value })
                          }
                          placeholder="e.g. S or H0"
                          className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {selectedWidget.kind === 'toggle' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569] mb-1">
                          ON Message
                        </label>
                        <input
                          type="text"
                          value={selectedWidget.onMessage || ''}
                          onChange={(e) =>
                            handleUpdateWidget(selectedWidget.id, { onMessage: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569] mb-1">
                          OFF Message
                        </label>
                        <input
                          type="text"
                          value={selectedWidget.offMessage || ''}
                          onChange={(e) =>
                            handleUpdateWidget(selectedWidget.id, { offMessage: e.target.value })
                          }
                          className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                        />
                      </div>
                    </div>
                  )}

                  {selectedWidget.kind === 'dpad' && (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'upMessage', label: 'Forward (Up)' },
                        { key: 'downMessage', label: 'Back (Down)' },
                        { key: 'leftMessage', label: 'Left' },
                        { key: 'rightMessage', label: 'Right' },
                        { key: 'stopMessage', label: 'Stop / Center' },
                      ].map((f) => (
                        <div key={f.key} className={f.key === 'stopMessage' ? 'col-span-2' : ''}>
                          <label className="block text-[11px] font-medium text-[#475569] mb-1">
                            {f.label}
                          </label>
                          <input
                            type="text"
                            value={(selectedWidget as unknown as Record<string, string>)[f.key] || ''}
                            onChange={(e) =>
                              handleUpdateWidget(selectedWidget.id, {
                                [f.key]: e.target.value,
                              } as Partial<ControlWidget>)
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedWidget.kind === 'slider' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569] mb-1">
                          Message Template (use {'{VALUE}'})
                        </label>
                        <input
                          type="text"
                          value={selectedWidget.messageTemplate || ''}
                          onChange={(e) =>
                            handleUpdateWidget(selectedWidget.id, { messageTemplate: e.target.value })
                          }
                          placeholder="e.g. V{VALUE} or SERVO:{VALUE}"
                          className="w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-mono text-[#0F172A]"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-[#475569] mb-0.5">Min</label>
                          <input
                            type="number"
                            value={selectedWidget.min ?? 0}
                            onChange={(e) =>
                              handleUpdateWidget(selectedWidget.id, { min: Number(e.target.value) })
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#475569] mb-0.5">Max</label>
                          <input
                            type="number"
                            value={selectedWidget.max ?? 255}
                            onChange={(e) =>
                              handleUpdateWidget(selectedWidget.id, { max: Number(e.target.value) })
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[#475569] mb-0.5">Unit</label>
                          <input
                            type="text"
                            value={selectedWidget.unit || ''}
                            onChange={(e) =>
                              handleUpdateWidget(selectedWidget.id, { unit: e.target.value })
                            }
                            placeholder="° / %"
                            className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Live Serial / Command Monitor */}
          <div className="bg-[#08121E]/92 backdrop-blur-md border border-white/15 rounded-2xl overflow-hidden shadow-lg">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <p className="text-xs font-semibold text-white">Live TX / RX Monitor</p>
              <button
                type="button"
                onClick={() => setLogs([])}
                className="text-[11px] text-sky-300 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="h-64 overflow-y-auto px-4 py-3 font-mono text-[11px] space-y-1.5">
              {logs.length === 0 ? (
                <p className="text-slate-400">No messages yet.</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex gap-2 leading-snug">
                    <span className="text-slate-500 shrink-0 tabular-nums">{entry.time}</span>
                    <span
                      className={
                        entry.dir === 'tx'
                          ? 'text-[#38BDF8] font-semibold shrink-0'
                          : entry.dir === 'rx'
                          ? 'text-[#34D399] font-semibold shrink-0'
                          : 'text-amber-300 shrink-0'
                      }
                    >
                      {entry.dir === 'tx' ? 'TX→' : entry.dir === 'rx' ? 'RX←' : 'SYS'}
                    </span>
                    <span className="text-slate-100 break-all">{entry.text}</span>
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualMsg.trim()) return;
                void sendCommand(manualMsg, 'Manual');
                setManualMsg('');
              }}
              className="p-3 border-t border-white/10 flex items-center gap-2"
            >
              <input
                type="text"
                value={manualMsg}
                onChange={(e) => setManualMsg(e.target.value)}
                placeholder="Send custom command…"
                className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-400 focus:border-[#38BDF8] focus:outline-none"
              />
              <button
                type="submit"
                className="p-2 rounded-lg bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer"
                aria-label="Send manual command"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* New Project Modal */}
      {newProjectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setNewProjectOpen(false)}
            className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
            aria-label="Close new project modal"
          />
          <form
            onSubmit={handleCreateProject}
            className="relative z-10 w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] p-6 space-y-4 animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Create new command panel
              </h3>
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Project name
              </label>
              <input
                type="text"
                required
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="e.g. Bluetooth Robot Arm, Smart Garden"
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Board</label>
                <select
                  value={newProjBoard}
                  onChange={(e) => setNewProjBoard(e.target.value as ControlProject['board'])}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] bg-white"
                >
                  <option value="Arduino + HC-05">Arduino + HC-05</option>
                  <option value="ESP32 / ESP8266">ESP32 / ESP8266</option>
                  <option value="Arduino USB">Arduino USB</option>
                  <option value="Custom STEM">Custom STEM</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Link</label>
                <select
                  value={newProjConn}
                  onChange={(e) => setNewProjConn(e.target.value as ConnectionMode)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] bg-white"
                >
                  <option value="serial">HC-05 / Serial</option>
                  <option value="bt-ble">Bluetooth BLE</option>
                  <option value="wifi-ws">Wi-Fi WebSocket</option>
                  <option value="wifi-http">Wi-Fi HTTP</option>
                  <option value="sim">Test Mode</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0284C7] text-white text-sm font-semibold hover:bg-[#0369A1] cursor-pointer"
            >
              Create &amp; customize controls
            </button>
          </form>
        </div>
      )}

      {/* Auto-generated Arduino / ESP32 Sketch Modal */}
      {sketchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setSketchOpen(false)}
            className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
            aria-label="Close code modal"
          />
          <div className="relative z-10 w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden animate-pop-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Matching Hardware Sketch
                </h3>
                <p className="text-xs text-[#64748B]">
                  Auto-generated with every button message from &ldquo;{activeProject.name}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSketchOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setSketchTab('arduino')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    sketchTab === 'arduino' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  Arduino + HC-05 (Bluetooth)
                </button>
                <button
                  type="button"
                  onClick={() => setSketchTab('esp32')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    sketchTab === 'esp32' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  ESP32 (Wi-Fi)
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopySketch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] cursor-pointer"
              >
                {copiedSketch ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSketch ? 'Copied!' : 'Copy sketch'}
              </button>
            </div>

            <div className="p-5">
              <pre className="max-h-[420px] overflow-auto rounded-xl bg-[#0B1220] text-[#E2E8F0] p-4 text-xs font-mono leading-relaxed">
                {sketchCode}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
