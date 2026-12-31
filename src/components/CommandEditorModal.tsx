import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  WIDGET_COLOR_STYLES,
  getPaletteItem,
  sanitizeCommandText,
} from '../lib/canvasLogic';
import type { ControlWidget, WidgetColor } from '../types/forge';

interface CommandEditorModalProps {
  widget: ControlWidget | null;
  onClose: () => void;
  onSave: (updated: ControlWidget) => void;
  onDelete: (id: string) => void;
}

const COLOR_OPTIONS: WidgetColor[] = [
  'sky',
  'teal',
  'emerald',
  'amber',
  'rose',
  'indigo',
  'slate',
];

export function CommandEditorModal({
  widget,
  onClose,
  onSave,
  onDelete,
}: CommandEditorModalProps) {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState<WidgetColor>('sky');
  const [pressMessage, setPressMessage] = useState('');
  const [releaseMessage, setReleaseMessage] = useState('');
  const [onLabel, setOnLabel] = useState('ON');
  const [offLabel, setOffLabel] = useState('OFF');
  const [onMessage, setOnMessage] = useState('1');
  const [offMessage, setOffMessage] = useState('0');
  const [upMessage, setUpMessage] = useState('F');
  const [downMessage, setDownMessage] = useState('B');
  const [leftMessage, setLeftMessage] = useState('L');
  const [rightMessage, setRightMessage] = useState('R');
  const [stopMessage, setStopMessage] = useState('S');
  const [min, setMin] = useState(0);
  const [max, setMax] = useState(255);
  const [step, setStep] = useState(5);
  const [unit, setUnit] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('PWM:{VALUE}');

  useEffect(() => {
    if (!widget) return;
    setLabel(widget.label);
    setColor(widget.color);
    setPressMessage(widget.pressMessage ?? '');
    setReleaseMessage(widget.releaseMessage ?? '');
    setOnLabel(widget.onLabel ?? 'ON');
    setOffLabel(widget.offLabel ?? 'OFF');
    setOnMessage(widget.onMessage ?? '1');
    setOffMessage(widget.offMessage ?? '0');
    setUpMessage(widget.upMessage ?? 'F');
    setDownMessage(widget.downMessage ?? 'B');
    setLeftMessage(widget.leftMessage ?? 'L');
    setRightMessage(widget.rightMessage ?? 'R');
    setStopMessage(widget.stopMessage ?? 'S');
    setMin(widget.min ?? 0);
    setMax(widget.max ?? 255);
    setStep(widget.step ?? 5);
    setUnit(widget.unit ?? '');
    setMessageTemplate(widget.messageTemplate ?? 'PWM:{VALUE}');
  }, [widget]);

  if (!widget) return null;

  const paletteMeta = getPaletteItem(widget.kind);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedLabel = label.trim().slice(0, 28) || paletteMeta.defaultLabel;
    const next: ControlWidget = {
      ...widget,
      label: cleanedLabel,
      color,
    };

    if (widget.kind === 'button' || widget.kind === 'stop') {
      next.pressMessage = sanitizeCommandText(pressMessage, widget.kind === 'stop' ? 'S' : 'ON');
    } else if (widget.kind === 'hold') {
      next.pressMessage = sanitizeCommandText(pressMessage, 'H1');
      next.releaseMessage = sanitizeCommandText(releaseMessage, '');
    } else if (widget.kind === 'toggle') {
      next.onLabel = onLabel.trim().slice(0, 12) || 'ON';
      next.offLabel = offLabel.trim().slice(0, 12) || 'OFF';
      next.onMessage = sanitizeCommandText(onMessage, '1');
      next.offMessage = sanitizeCommandText(offMessage, '0');
    } else if (widget.kind === 'dpad') {
      next.upMessage = sanitizeCommandText(upMessage, 'F');
      next.downMessage = sanitizeCommandText(downMessage, 'B');
      next.leftMessage = sanitizeCommandText(leftMessage, 'L');
      next.rightMessage = sanitizeCommandText(rightMessage, 'R');
      next.stopMessage = sanitizeCommandText(stopMessage, 'S');
    } else if (widget.kind === 'slider') {
      const safeMin = Number.isFinite(min) ? min : 0;
      const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
      const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
      next.min = safeMin;
      next.max = safeMax;
      next.step = safeStep;
      next.unit = unit.trim().slice(0, 8);
      next.messageTemplate = sanitizeCommandText(messageTemplate, 'PWM:{VALUE}');
    }

    onSave(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cmd-editor-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide accent-text">
              {paletteMeta.name}
            </p>
            <h3 id="cmd-editor-title" className="font-display text-lg font-bold text-[#0F172A]">
              Edit button &amp; command
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="w-9 h-9 rounded-xl border border-[#E2E8F0] flex items-center justify-center text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="widget-name-input"
              className="block text-xs font-semibold text-[#334155] mb-1.5"
            >
              Button name
            </label>
            <input
              id="widget-name-input"
              type="text"
              required
              maxLength={28}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Headlight, Pump, Fan"
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm text-[#0F172A] accent-focus focus:outline-none"
            />
          </div>

          {(widget.kind === 'button' || widget.kind === 'stop') && (
            <div>
              <label
                htmlFor="widget-press-cmd"
                className="block text-xs font-semibold text-[#334155] mb-1.5"
              >
                Command sent to device
              </label>
              <input
                id="widget-press-cmd"
                type="text"
                required
                maxLength={64}
                value={pressMessage}
                onChange={(e) => setPressMessage(e.target.value)}
                placeholder={widget.kind === 'stop' ? 'S' : 'ON'}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 font-mono text-sm text-[#0F172A] accent-focus focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Exact text transmitted to your connected module when tapped.
              </p>
            </div>
          )}

          {widget.kind === 'hold' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="widget-hold-down"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Press command
                </label>
                <input
                  id="widget-hold-down"
                  type="text"
                  required
                  value={pressMessage}
                  onChange={(e) => setPressMessage(e.target.value)}
                  placeholder="H1"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-sm accent-focus focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="widget-hold-up"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Release command
                </label>
                <input
                  id="widget-hold-up"
                  type="text"
                  value={releaseMessage}
                  onChange={(e) => setReleaseMessage(e.target.value)}
                  placeholder="H0"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-sm accent-focus focus:outline-none"
                />
              </div>
            </div>
          )}

          {widget.kind === 'toggle' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="widget-on-cmd"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  ON command
                </label>
                <input
                  id="widget-on-cmd"
                  type="text"
                  required
                  value={onMessage}
                  onChange={(e) => setOnMessage(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-sm accent-focus focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="widget-off-cmd"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  OFF command
                </label>
                <input
                  id="widget-off-cmd"
                  type="text"
                  required
                  value={offMessage}
                  onChange={(e) => setOffMessage(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-sm accent-focus focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="widget-on-label"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  ON text
                </label>
                <input
                  id="widget-on-label"
                  type="text"
                  value={onLabel}
                  onChange={(e) => setOnLabel(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs accent-focus focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="widget-off-label"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  OFF text
                </label>
                <input
                  id="widget-off-label"
                  type="text"
                  value={offLabel}
                  onChange={(e) => setOffLabel(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs accent-focus focus:outline-none"
                />
              </div>
            </div>
          )}

          {widget.kind === 'dpad' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'dpad-up', label: 'Up / Forward', val: upMessage, set: setUpMessage },
                { id: 'dpad-down', label: 'Down / Back', val: downMessage, set: setDownMessage },
                { id: 'dpad-left', label: 'Left', val: leftMessage, set: setLeftMessage },
                { id: 'dpad-right', label: 'Right', val: rightMessage, set: setRightMessage },
                { id: 'dpad-stop', label: 'Stop', val: stopMessage, set: setStopMessage },
              ].map((field) => (
                <div key={field.id}>
                  <label
                    htmlFor={field.id}
                    className="block text-[11px] font-semibold text-[#475569] mb-1"
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="text"
                    required
                    value={field.val}
                    onChange={(e) => field.set(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] px-2.5 py-2 font-mono text-sm accent-focus focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}

          {widget.kind === 'slider' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="widget-slider-tpl"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Command format (use {'{VALUE}'})
                </label>
                <input
                  id="widget-slider-tpl"
                  type="text"
                  required
                  value={messageTemplate}
                  onChange={(e) => setMessageTemplate(e.target.value)}
                  placeholder="PWM:{VALUE}"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2 font-mono text-sm accent-focus focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label htmlFor="slider-min" className="block text-[11px] text-[#475569] mb-1">
                    Min
                  </label>
                  <input
                    id="slider-min"
                    type="number"
                    value={min}
                    onChange={(e) => setMin(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="slider-max" className="block text-[11px] text-[#475569] mb-1">
                    Max
                  </label>
                  <input
                    id="slider-max"
                    type="number"
                    value={max}
                    onChange={(e) => setMax(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="slider-step" className="block text-[11px] text-[#475569] mb-1">
                    Step
                  </label>
                  <input
                    id="slider-step"
                    type="number"
                    min={1}
                    value={step}
                    onChange={(e) => setStep(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="slider-unit" className="block text-[11px] text-[#475569] mb-1">
                    Unit
                  </label>
                  <input
                    id="slider-unit"
                    type="text"
                    maxLength={8}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="%"
                    className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-[#334155] mb-2">Button color</p>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_OPTIONS.map((c) => {
                const active = color === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Color ${WIDGET_COLOR_STYLES[c].name}`}
                    className={`w-7 h-7 rounded-lg transition-transform cursor-pointer ${WIDGET_COLOR_STYLES[c].swatch} ${
                      active ? 'ring-2 ring-offset-2 ring-[#0F172A] scale-110' : 'hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onDelete(widget.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl accent-bg text-white text-xs font-semibold cursor-pointer"
              >
                Save command
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
