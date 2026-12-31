import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDGET_PALETTE,
  clampCanvasPosition,
  createCanvasWidget,
  extractCommandsFromWidgets,
  formatSliderCommand,
  generateBleSketch,
  getNextAutoPosition,
  sanitizeCommandText,
  summarizeWidgetCommand,
} from './canvasLogic';

test('WIDGET_PALETTE includes convenient IoT control types', () => {
  const kinds = WIDGET_PALETTE.map((item) => item.kind);
  assert.ok(kinds.includes('button'));
  assert.ok(kinds.includes('hold'));
  assert.ok(kinds.includes('toggle'));
  assert.ok(kinds.includes('dpad'));
  assert.ok(kinds.includes('slider'));
  assert.ok(kinds.includes('stop'));
});

test('clampCanvasPosition keeps dragged buttons inside canvas bounds', () => {
  assert.deepEqual(clampCanvasPosition(-50, -20, 800, 500, 176, 112, 16), { x: 16, y: 16 });
  assert.deepEqual(clampCanvasPosition(950, 700, 800, 500, 176, 112, 16), { x: 608, y: 372 });
  assert.deepEqual(clampCanvasPosition(220, 140, 800, 500, 176, 112, 16), { x: 220, y: 140 });
});

test('createCanvasWidget assigns sensible defaults and custom label', () => {
  const push = createCanvasWidget('button', {
    id: 'w1',
    label: '  Pump  ',
    x: 40,
    y: 50,
    canvasWidth: 800,
    canvasHeight: 500,
  });
  assert.equal(push.label, 'Pump');
  assert.equal(push.pressMessage, 'ON');
  assert.equal(push.x, 40);
  assert.equal(push.y, 50);

  const stop = createCanvasWidget('stop', {
    id: 'w2',
    x: 1000,
    y: 1000,
    canvasWidth: 500,
    canvasHeight: 400,
  });
  assert.equal(stop.label, 'Stop');
  assert.equal(stop.pressMessage, 'S');
  assert.ok((stop.x ?? 0) <= 500 - 168 - 16);
});

test('getNextAutoPosition staggers buttons neatly without leaving bounds', () => {
  const p0 = getNextAutoPosition(0, 700, 480, 176, 112);
  const p1 = getNextAutoPosition(1, 700, 480, 176, 112);
  assert.notEqual(p0.x, p1.x);
  assert.equal(p0.y, p1.y);
});

test('formatSliderCommand substitutes {VALUE} or appends value', () => {
  const w = createCanvasWidget('slider', {
    id: 's1',
    x: 16,
    y: 16,
    canvasWidth: 700,
    canvasHeight: 480,
  });
  assert.equal(formatSliderCommand({ ...w, messageTemplate: 'SPD:{VALUE}' }, 180), 'SPD:180');
  assert.equal(formatSliderCommand({ ...w, messageTemplate: 'V' }, 90), 'V90');
});

test('sanitizeCommandText strips newlines and caps length', () => {
  assert.equal(sanitizeCommandText('LED_1\r\n'), 'LED_1');
  assert.equal(sanitizeCommandText('  MOVE  '), 'MOVE');
  assert.equal(sanitizeCommandText(undefined, 'ON'), 'ON');
});

test('extractCommandsFromWidgets and generateBleSketch reflect edited commands', () => {
  const w1 = {
    ...createCanvasWidget('button', { id: 'b1', x: 16, y: 16, canvasWidth: 700, canvasHeight: 480 }),
    pressMessage: 'LED_ON',
  };
  const w2 = {
    ...createCanvasWidget('toggle', { id: 't1', x: 220, y: 16, canvasWidth: 700, canvasHeight: 480 }),
    onMessage: 'FAN_1',
    offMessage: 'FAN_0',
  };
  const cmds = extractCommandsFromWidgets([w1, w2]);
  assert.deepEqual(cmds, ['LED_ON', 'FAN_1', 'FAN_0']);
  assert.equal(summarizeWidgetCommand(w1), 'LED_ON');

  const sketch = generateBleSketch('Bot-BLE', [w1, w2]);
  assert.ok(sketch.includes('cmd == "LED_ON"'));
  assert.ok(sketch.includes('cmd == "FAN_1"'));
  assert.ok(sketch.includes('Bot-BLE'));
});
