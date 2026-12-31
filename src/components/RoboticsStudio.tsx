import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bluetooth,
  BluetoothConnected,
  Check,
  Code2,
  Copy,
  ExternalLink,
  GripVertical,
  Hand,
  Loader2,
  OctagonX,
  Pencil,
  Power,
  Send,
  SlidersHorizontal,
  Square,
  Terminal,
  ToggleRight,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import {
  CANVAS_MIN_HEIGHT,
  WIDGET_COLOR_STYLES,
  WIDGET_EDGE_PADDING,
  WIDGET_PALETTE,
  clampCanvasPosition,
  createCanvasWidget,
  formatSliderCommand,
  generateBleSketch,
  getNextAutoPosition,
  getWidgetDimensions,
  summarizeWidgetCommand,
} from '../lib/canvasLogic';
import {
  formatBluetoothError,
  type BluetoothErrorInfo,
} from '../lib/forgeLogic';
import {
  connectBleUart,
  connectSerial,
  isBluetoothSupported,
  isSerialSupported,
  type HardwareHandle,
} from '../lib/hardwareLink';
import { CommandEditorModal } from './CommandEditorModal';
import type {
  ControlWidget,
  EmoMood,
  SerialLogEntry,
  WidgetKind,
} from '../types/forge';

const STORAGE_CANVAS_KEY = 'forge_ble_canvas_v2';

interface RoboticsStudioProps {
  onEmoReact?: (mood: EmoMood) => void;
}

const PALETTE_ICONS: Record<WidgetKind, typeof Power> = {
  button: Power,
  hold: Hand,
  toggle: ToggleRight,
  dpad: ArrowUp,
  slider: SlidersHorizontal,
  stop: OctagonX,
};

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function loadSavedWidgets(): ControlWidget[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_CANVAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function RoboticsStudio({ onEmoReact }: RoboticsStudioProps) {
  const [connStatus, setConnStatus] = useState<'disconnected' | 'searching' | 'connected'>('disconnected');
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [deviceName, setDeviceName] = useState('');
  const [connErrorInfo, setConnErrorInfo] = useState<BluetoothErrorInfo | null>(null);

  const [widgets, setWidgets] = useState<ControlWidget[]>(() => loadSavedWidgets());
  const [nextButtonName, setNextButtonName] = useState('');
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null);
  const [toggleStates, setToggleStates] = useState<Record<string, boolean>>({});
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [activePressId, setActivePressId] = useState<string | null>(null);
  const [isCanvasDropActive, setIsCanvasDropActive] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 900, height: CANVAS_MIN_HEIGHT });
  const dragStateRef = useRef<{
    id: string;
    kind: WidgetKind;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handleRef = useRef<HardwareHandle | null>(null);
  const [logs, setLogs] = useState<SerialLogEntry[]>([]);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [lastReceived, setLastReceived] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);

  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const appendLog = useCallback((dir: SerialLogEntry['dir'], text: string) => {
    const entry: SerialLogEntry = {
      id: crypto.randomUUID(),
      dir,
      text,
      time: nowTime(),
    };
    setLogs((prev) => [entry, ...prev].slice(0, 80));
    if (dir === 'tx') setLastSent(text);
    if (dir === 'rx') setLastReceived(text);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_CANVAS_KEY, JSON.stringify(widgets));
    } catch {
      // storage quota guard
    }
  }, [widgets]);

  useEffect(() => {
    if (connStatus !== 'connected') return;
    const node = canvasRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0) {
        setCanvasSize((prev) => ({
          width: Math.round(rect.width),
          height: Math.max(prev.height, CANVAS_MIN_HEIGHT),
        }));
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(node);
    return () => ro.disconnect();
  }, [connStatus]);

  useEffect(() => {
    return () => {
      if (handleRef.current) {
        void handleRef.current.disconnect();
        handleRef.current = null;
      }
    };
  }, []);

  const dynamicCanvasHeight = useMemo(() => {
    let maxBottom = CANVAS_MIN_HEIGHT;
    for (const w of widgets) {
      const dims = getWidgetDimensions(w.kind);
      const bottom = (w.y ?? WIDGET_EDGE_PADDING) + dims.height + WIDGET_EDGE_PADDING + 24;
      if (bottom > maxBottom) maxBottom = bottom;
    }
    return Math.round(maxBottom);
  }, [widgets]);

  const sendCommand = useCallback(
    async (raw: string) => {
      const command = raw.trim();
      if (!command) return;

      appendLog('tx', command);
      onEmoReact?.('happy');

      if (isPreviewMode || !handleRef.current) {
        window.setTimeout(() => {
          appendLog('rx', `OK:${command} (preview)`);
        }, 120);
        return;
      }

      try {
        await handleRef.current.send(command, 'lf');
      } catch (err) {
        appendLog(
          'sys',
          err instanceof Error ? `Send failed: ${err.message}` : 'Failed to send command.'
        );
      }
    },
    [appendLog, isPreviewMode, onEmoReact]
  );

  const handleConnect = async () => {
    setConnErrorInfo(null);
    const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
    const serialSupported = isSerialSupported();

    if (!isBluetoothSupported()) {
      setConnErrorInfo(
        formatBluetoothError(
          { name: 'NotSupportedError' },
          { isEmbedded, serialSupported }
        )
      );
      return;
    }

    setConnStatus('searching');
    try {
      const handle = await connectBleUart(
        (rxText) => appendLog('rx', rxText),
        () => {
          handleRef.current = null;
          setConnStatus('disconnected');
          setDeviceName('');
          setIsPreviewMode(false);
          appendLog('sys', 'Bluetooth device disconnected.');
        }
      );

      handleRef.current = handle;
      setDeviceName(handle.label || 'Bluetooth Device');
      setIsPreviewMode(false);
      setConnStatus('connected');
      setLogs([]);
      setLastSent(null);
      setLastReceived(null);
      appendLog('sys', `Connected to ${handle.label || 'Bluetooth Device'}.`);
      onEmoReact?.('celebrating');
    } catch (err) {
      setConnStatus('disconnected');
      setConnErrorInfo(formatBluetoothError(err, { isEmbedded, serialSupported }));
    }
  };

  const handleConnectSerial = async () => {
    setConnErrorInfo(null);
    setConnStatus('searching');
    try {
      const handle = await connectSerial(
        9600,
        (rxText) => appendLog('rx', rxText),
        () => {
          handleRef.current = null;
          setConnStatus('disconnected');
          setDeviceName('');
          setIsPreviewMode(false);
          appendLog('sys', 'Serial device disconnected.');
        }
      );

      handleRef.current = handle;
      setDeviceName(handle.label || 'USB / Paired Serial');
      setIsPreviewMode(false);
      setConnStatus('connected');
      setLogs([]);
      setLastSent(null);
      setLastReceived(null);
      appendLog('sys', `Connected via serial to ${handle.label || 'device'}.`);
      onEmoReact?.('celebrating');
    } catch (err) {
      setConnStatus('disconnected');
      setConnErrorInfo(
        formatBluetoothError(err, {
          isEmbedded: typeof window !== 'undefined' && window.self !== window.top,
          serialSupported: isSerialSupported(),
        })
      );
    }
  };

  const handleOpenPreview = () => {
    setConnErrorInfo(null);
    setIsPreviewMode(true);
    setDeviceName('Preview Canvas');
    setConnStatus('connected');
    setLogs([]);
    setLastSent(null);
    setLastReceived(null);
    appendLog('sys', 'Blank canvas ready. Connect a Bluetooth module anytime to transmit live.');
    onEmoReact?.('curious');
  };

  const handleDisconnect = async () => {
    if (handleRef.current) {
      const h = handleRef.current;
      handleRef.current = null;
      await h.disconnect();
    }
    setConnStatus('disconnected');
    setDeviceName('');
    setIsPreviewMode(false);
    setEditingWidgetId(null);
    onEmoReact?.('happy');
  };

  const addWidgetAt = useCallback(
    (kind: WidgetKind, dropX?: number, dropY?: number) => {
      const dims = getWidgetDimensions(kind);
      const width = canvasRef.current?.clientWidth || canvasSize.width || 800;
      const height = Math.max(dynamicCanvasHeight, CANVAS_MIN_HEIGHT);

      const pos =
        typeof dropX === 'number' && typeof dropY === 'number'
          ? clampCanvasPosition(
              dropX - dims.width / 2,
              dropY - 24,
              width,
              height,
              dims.width,
              dims.height
            )
          : getNextAutoPosition(widgets.length, width, height, dims.width, dims.height);

      const widget = createCanvasWidget(kind, {
        id: crypto.randomUUID(),
        label: nextButtonName.trim() || undefined,
        x: pos.x,
        y: pos.y,
        canvasWidth: width,
        canvasHeight: Math.max(height, pos.y + dims.height + WIDGET_EDGE_PADDING),
      });

      setWidgets((prev) => [...prev, widget]);
      setNextButtonName('');
      onEmoReact?.('curious');
    },
    [canvasSize.width, dynamicCanvasHeight, nextButtonName, onEmoReact, widgets.length]
  );

  const handlePaletteDragStart = (e: React.DragEvent, kind: WidgetKind) => {
    e.dataTransfer.setData('application/x-forge-widget', kind);
    e.dataTransfer.setData('text/plain', kind);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isCanvasDropActive) setIsCanvasDropActive(true);
  };

  const handleCanvasDragLeave = () => {
    setIsCanvasDropActive(false);
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsCanvasDropActive(false);
    const rawKind = (e.dataTransfer.getData('application/x-forge-widget') ||
      e.dataTransfer.getData('text/plain')) as WidgetKind;
    if (!WIDGET_PALETTE.some((item) => item.kind === rawKind)) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) {
      addWidgetAt(rawKind);
      return;
    }
    addWidgetAt(rawKind, e.clientX - rect.left, e.clientY - rect.top);
  };

  const handleWidgetDragPointerDown = (e: React.PointerEvent, widget: ControlWidget) => {
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      id: widget.id,
      kind: widget.kind,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: widget.x ?? WIDGET_EDGE_PADDING,
      originY: widget.y ?? WIDGET_EDGE_PADDING,
    };
    setDraggingId(widget.id);
  };

  const handleWidgetDragPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const width = canvasRef.current?.clientWidth || canvasSize.width || 800;
    const dims = getWidgetDimensions(drag.kind);
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const maxH = Math.max(dynamicCanvasHeight + 240, CANVAS_MIN_HEIGHT + 240);
    const clamped = clampCanvasPosition(
      drag.originX + dx,
      drag.originY + dy,
      width,
      maxH,
      dims.width,
      dims.height
    );
    setWidgets((prev) =>
      prev.map((w) => (w.id === drag.id ? { ...w, x: clamped.x, y: clamped.y } : w))
    );
  };

  const handleWidgetDragPointerUp = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setDraggingId(null);
  };

  const editingWidget = useMemo(
    () => widgets.find((w) => w.id === editingWidgetId) ?? null,
    [editingWidgetId, widgets]
  );

  const generatedSketch = useMemo(
    () => generateBleSketch(deviceName || 'Forge-BLE', widgets),
    [deviceName, widgets]
  );

  const handleCopySketch = async () => {
    try {
      await navigator.clipboard.writeText(generatedSketch);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  if (connStatus !== 'connected') {
    const searching = connStatus === 'searching';
    return (
      <div className="min-h-[62vh] flex items-center justify-center py-6">
        <div className="w-full max-w-md bg-white/95 backdrop-blur-md border border-white/80 rounded-3xl p-8 sm:p-10 text-center shadow-2xl space-y-6">
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            {searching && (
              <span className="absolute inset-0 rounded-full accent-soft-bg animate-ping opacity-70" />
            )}
            <div className="relative w-20 h-20 rounded-3xl accent-soft-bg accent-text flex items-center justify-center shadow-inner">
              {searching ? (
                <Loader2 className="w-9 h-9 animate-spin" />
              ) : (
                <Bluetooth className="w-9 h-9" />
              )}
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              Bluetooth Controller
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              {searching
                ? 'Turn on Bluetooth and select your nearby module from the device list.'
                : 'Tap Connect to enable Bluetooth, search nearby devices, and open your blank button canvas.'}
            </p>
          </div>

          <button
            type="button"
            disabled={searching}
            onClick={handleConnect}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl accent-bg text-white text-base font-semibold shadow-lg transition-all disabled:opacity-70 cursor-pointer"
          >
            {searching ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Searching nearby devices…
              </>
            ) : (
              <>
                <Bluetooth className="w-5 h-5" />
                Connect
              </>
            )}
          </button>

          {connErrorInfo && (
            <div
              role="alert"
              className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-4 py-3.5 text-left leading-relaxed space-y-2.5"
            >
              <p>{connErrorInfo.message}</p>
              {(connErrorInfo.needsNewTab || connErrorInfo.suggestSerial) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {connErrorInfo.needsNewTab && (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] text-white text-[11px] font-semibold hover:bg-[#1E293B] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Forge in a new tab
                    </a>
                  )}
                  {connErrorInfo.suggestSerial && (
                    <button
                      type="button"
                      onClick={handleConnectSerial}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-[11px] font-semibold hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <Usb className="w-3.5 h-3.5 accent-text" />
                      Or connect via USB / Paired HC-05 Serial
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={handleOpenPreview}
              className="text-xs font-medium accent-text hover:underline cursor-pointer"
            >
              Open blank canvas without a device
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl px-4 sm:px-5 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
            <BluetoothConnected className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isPreviewMode ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
                }`}
              />
              <p className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
                {deviceName}
              </p>
            </div>
            <p className="text-[11px] text-[#64748B] truncate">
              {isPreviewMode
                ? 'Canvas preview — commands logged locally'
                : 'Connected via Bluetooth — tap buttons to transmit'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastSent && (
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] font-mono text-[#0F172A]">
              <Send className="w-3 h-3 accent-text" />
              <span>TX: {lastSent}</span>
              {lastReceived && (
                <>
                  <span className="text-[#94A3B8]">|</span>
                  <span className="text-[#059669]">RX: {lastReceived}</span>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              logOpen
                ? 'accent-soft-bg accent-border accent-text'
                : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Log ({logs.length})
          </button>

          <button
            type="button"
            onClick={() => setCodeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            Code
          </button>

          {widgets.length > 0 && (
            <button
              type="button"
              onClick={() => setWidgets([])}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] hover:text-[#DC2626] hover:border-[#FECACA] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}

          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] cursor-pointer"
          >
            Disconnect
          </button>
        </div>
      </div>

      <div className="bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl p-3.5 sm:p-4 shadow-md space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-bold text-[#0F172A]">
              Drag buttons onto the canvas
            </p>
            <p className="text-[11px] text-[#64748B]">
              Or tap any button type below to place it right away. Click{' '}
              <span className="font-semibold text-[#0F172A]">Edit</span> at the top of any button to change its command.
            </p>
          </div>
          <div className="sm:w-56 shrink-0">
            <label htmlFor="palette-btn-name" className="sr-only">
              Name for next button
            </label>
            <input
              id="palette-btn-name"
              type="text"
              maxLength={28}
              value={nextButtonName}
              onChange={(e) => setNextButtonName(e.target.value)}
              placeholder="Name next button (optional)"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] accent-focus focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
          {WIDGET_PALETTE.map((item) => {
            const Icon = PALETTE_ICONS[item.kind];
            return (
              <button
                key={item.kind}
                type="button"
                draggable
                onDragStart={(e) => handlePaletteDragStart(e, item.kind)}
                onClick={() => addWidgetAt(item.kind)}
                className="group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#94A3B8] text-left transition-all cursor-grab active:cursor-grabbing"
              >
                <span className="w-8 h-8 rounded-lg accent-soft-bg accent-text flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#0F172A] truncate">
                    {item.name}
                  </span>
                  <span className="block text-[10px] font-mono text-[#64748B] truncate">
                    {item.defaultCommandHint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={canvasRef}
        onDragOver={handleCanvasDragOver}
        onDragLeave={handleCanvasDragLeave}
        onDrop={handleCanvasDrop}
        data-testid="ble-blank-canvas"
        style={{ minHeight: `${dynamicCanvasHeight}px` }}
        className={`relative w-full rounded-3xl border-2 border-dashed transition-colors overflow-hidden shadow-xl bg-white/94 backdrop-blur-md bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:22px_22px] ${
          isCanvasDropActive
            ? 'accent-border ring-4 accent-ring bg-[#F0F9FF]/95'
            : 'border-white/80'
        }`}
      >
        {widgets.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center pointer-events-none select-none">
            <div className="w-14 h-14 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] mb-3">
              <Bluetooth className="w-6 h-6" />
            </div>
            <p className="font-display text-lg font-bold text-[#0F172A]">
              Blank Canvas
            </p>
            <p className="mt-1 text-xs text-[#64748B] max-w-xs leading-relaxed">
              Drag any button from above and drop it here — or tap a button type to add it.
            </p>
          </div>
        )}

        {widgets.map((widget) => {
          const dims = getWidgetDimensions(widget.kind);
          const colorStyle = WIDGET_COLOR_STYLES[widget.color] ?? WIDGET_COLOR_STYLES.sky;
          const clampedPos = clampCanvasPosition(
            widget.x ?? WIDGET_EDGE_PADDING,
            widget.y ?? WIDGET_EDGE_PADDING,
            canvasSize.width,
            Math.max(dynamicCanvasHeight, CANVAS_MIN_HEIGHT),
            dims.width,
            dims.height
          );
          const isToggleOn = Boolean(toggleStates[widget.id]);
          const sliderVal = sliderValues[widget.id] ?? widget.defaultValue ?? 120;
          const isDragging = draggingId === widget.id;

          return (
            <div
              key={widget.id}
              data-testid={`canvas-widget-${widget.id}`}
              style={{
                left: `${clampedPos.x}px`,
                top: `${clampedPos.y}px`,
                width: `${Math.min(dims.width, Math.max(150, canvasSize.width - WIDGET_EDGE_PADDING * 2))}px`,
              }}
              className={`absolute rounded-2xl bg-white border border-[#CBD5E1] shadow-lg select-none transition-shadow ${
                isDragging ? 'z-30 shadow-2xl ring-2 accent-ring' : 'z-10 hover:shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-t-2xl bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <div
                  onPointerDown={(e) => handleWidgetDragPointerDown(e, widget)}
                  onPointerMove={handleWidgetDragPointerMove}
                  onPointerUp={handleWidgetDragPointerUp}
                  onPointerCancel={handleWidgetDragPointerUp}
                  className="flex items-center gap-1 min-w-0 flex-1 cursor-grab active:cursor-grabbing touch-none"
                  title="Drag to move"
                >
                  <GripVertical className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                  <span className="text-xs font-bold text-[#0F172A] truncate">
                    {widget.label}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingWidgetId(widget.id);
                  }}
                  aria-label={`Edit ${widget.label} command`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#64748B] text-[10px] font-semibold text-[#334155] cursor-pointer shrink-0"
                >
                  <Pencil className="w-2.5 h-2.5" />
                  Edit
                </button>
              </div>

              <div className="p-2.5 space-y-1.5">
                {(widget.kind === 'button' || widget.kind === 'stop') && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePressId(widget.id);
                      void sendCommand(widget.pressMessage || (widget.kind === 'stop' ? 'S' : 'ON'));
                      window.setTimeout(() => setActivePressId(null), 160);
                    }}
                    className={`w-full h-11 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer ${
                      activePressId === widget.id ? colorStyle.activeBtn : colorStyle.actionBtn
                    }`}
                  >
                    {widget.kind === 'stop' ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Power className="w-3.5 h-3.5" />
                    )}
                    <span>{widget.label}</span>
                  </button>
                )}

                {widget.kind === 'hold' && (
                  <button
                    type="button"
                    onPointerDown={() => {
                      setActivePressId(widget.id);
                      void sendCommand(widget.pressMessage || 'H1');
                    }}
                    onPointerUp={() => {
                      setActivePressId(null);
                      if (widget.releaseMessage?.trim()) {
                        void sendCommand(widget.releaseMessage);
                      }
                    }}
                    onPointerLeave={() => {
                      if (activePressId === widget.id) {
                        setActivePressId(null);
                        if (widget.releaseMessage?.trim()) {
                          void sendCommand(widget.releaseMessage);
                        }
                      }
                    }}
                    className={`w-full h-11 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 cursor-pointer touch-none ${
                      activePressId === widget.id ? colorStyle.activeBtn : colorStyle.actionBtn
                    }`}
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>Hold: {widget.label}</span>
                  </button>
                )}

                {widget.kind === 'toggle' && (
                  <button
                    type="button"
                    aria-pressed={isToggleOn}
                    onClick={() => {
                      const nextOn = !isToggleOn;
                      setToggleStates((prev) => ({ ...prev, [widget.id]: nextOn }));
                      void sendCommand(
                        nextOn ? widget.onMessage || '1' : widget.offMessage || '0'
                      );
                    }}
                    className={`w-full h-11 rounded-xl font-semibold text-xs flex items-center justify-between px-3 transition-colors cursor-pointer ${
                      isToggleOn
                        ? colorStyle.actionBtn
                        : 'bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    <span>{isToggleOn ? widget.onLabel || 'ON' : widget.offLabel || 'OFF'}</span>
                    <span
                      className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                        isToggleOn ? 'bg-white/30 justify-end' : 'bg-[#CBD5E1] justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>
                )}

                {widget.kind === 'dpad' && (
                  <div className="grid grid-cols-3 gap-1.5 place-items-center py-0.5">
                    <div />
                    <button
                      type="button"
                      aria-label={`${widget.label} Up`}
                      onClick={() => void sendCommand(widget.upMessage || 'F')}
                      className={`w-full h-12 rounded-xl flex items-center justify-center active:scale-95 cursor-pointer ${colorStyle.actionBtn}`}
                    >
                      <ArrowUp className="w-5 h-5" />
                    </button>
                    <div />
                    <button
                      type="button"
                      aria-label={`${widget.label} Left`}
                      onClick={() => void sendCommand(widget.leftMessage || 'L')}
                      className={`w-full h-12 rounded-xl flex items-center justify-center active:scale-95 cursor-pointer ${colorStyle.actionBtn}`}
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${widget.label} Stop`}
                      onClick={() => void sendCommand(widget.stopMessage || 'S')}
                      className="w-full h-12 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white flex items-center justify-center active:scale-95 cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${widget.label} Right`}
                      onClick={() => void sendCommand(widget.rightMessage || 'R')}
                      className={`w-full h-12 rounded-xl flex items-center justify-center active:scale-95 cursor-pointer ${colorStyle.actionBtn}`}
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>
                    <div />
                    <button
                      type="button"
                      aria-label={`${widget.label} Down`}
                      onClick={() => void sendCommand(widget.downMessage || 'B')}
                      className={`w-full h-12 rounded-xl flex items-center justify-center active:scale-95 cursor-pointer ${colorStyle.actionBtn}`}
                    >
                      <ArrowDown className="w-5 h-5" />
                    </button>
                    <div />
                  </div>
                )}

                {widget.kind === 'slider' && (
                  <div className="space-y-2 py-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span>Value</span>
                      <span className="font-mono accent-text tabular-nums">
                        {sliderVal}
                        {widget.unit || ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={widget.min ?? 0}
                      max={widget.max ?? 255}
                      step={widget.step ?? 5}
                      value={sliderVal}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        setSliderValues((prev) => ({ ...prev, [widget.id]: nextVal }));
                      }}
                      onPointerUp={(e) => {
                        const nextVal = Number((e.target as HTMLInputElement).value);
                        void sendCommand(formatSliderCommand(widget, nextVal));
                      }}
                      onKeyUp={(e) => {
                        const nextVal = Number((e.target as HTMLInputElement).value);
                        void sendCommand(formatSliderCommand(widget, nextVal));
                      }}
                      aria-label={`${widget.label} slider`}
                      style={{ accentColor: 'var(--accent)' }}
                      className="w-full cursor-pointer"
                    />
                  </div>
                )}

                <p className="text-[10px] font-mono text-[#64748B] truncate text-center">
                  CMD: {summarizeWidgetCommand(widget)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {logOpen && (
        <div className="bg-[#0F172A] border border-white/15 rounded-2xl p-4 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white">
              Live Bluetooth log (TX sent / RX received)
            </p>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="text-[11px] text-white/70 hover:text-white cursor-pointer"
            >
              Clear log
            </button>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-white/50 font-mono">
              No commands sent yet. Tap a button on the canvas above.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1 font-mono text-[11px]">
              {logs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-2.5">
                  <span className="text-white/40 shrink-0 tabular-nums">{entry.time}</span>
                  <span
                    className={`font-bold shrink-0 ${
                      entry.dir === 'tx'
                        ? 'text-[#38BDF8]'
                        : entry.dir === 'rx'
                          ? 'text-[#34D399]'
                          : 'text-[#FBBF24]'
                    }`}
                  >
                    {entry.dir === 'tx' ? 'TX →' : entry.dir === 'rx' ? 'RX ←' : 'SYS'}
                  </span>
                  <span className="text-white/90 break-all">{entry.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <CommandEditorModal
        widget={editingWidget}
        onClose={() => setEditingWidgetId(null)}
        onSave={(updated) => {
          setWidgets((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
          setEditingWidgetId(null);
          appendLog('sys', `Updated "${updated.label}" → ${summarizeWidgetCommand(updated)}`);
        }}
        onDelete={(id) => {
          setWidgets((prev) => prev.filter((w) => w.id !== id));
          setEditingWidgetId(null);
        }}
      />

      {codeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setCodeModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  Matching Arduino / BLE sketch
                </h3>
                <p className="text-xs text-[#64748B]">
                  Auto-generated from the exact button commands on your canvas.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySketch}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 accent-text" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCodeModalOpen(false)}
                  aria-label="Close code preview"
                  className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="p-5 bg-[#0F172A] text-[#E2E8F0] text-xs font-mono overflow-x-auto max-h-[60vh] leading-relaxed">
              {generatedSketch}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
