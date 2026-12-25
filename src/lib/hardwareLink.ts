import type { ControlProject, LineEnding } from '../types/forge';

/**
 * Formats an outgoing string with the selected serial/protocol line ending.
 */
export function formatOutgoing(message: string, ending: LineEnding): string {
  switch (ending) {
    case 'lf':
      return `${message}\n`;
    case 'crlf':
      return `${message}\r\n`;
    case 'cr':
      return `${message}\r`;
    default:
      return message;
  }
}

export function isSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

// Well-known BLE UART services (HM-10 / AT-09 and Nordic UART for ESP32 BLE)
export const BLE_UART_SERVICES = [
  0xffe0, // HM-10 / HC-08 / AT-09 BLE modules
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (ESP32 BLE)
];

const BLE_TX_CHARS = [
  0xffe1,
  '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
];

const BLE_RX_CHARS = [
  0xffe1,
  '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
];

interface MinimalSerialPort {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

interface MinimalBleCharacteristic {
  writeValueWithoutResponse?: (v: BufferSource) => Promise<void>;
  writeValue?: (v: BufferSource) => Promise<void>;
  startNotifications?: () => Promise<MinimalBleCharacteristic>;
  addEventListener?: (ev: string, fn: (e: Event) => void) => void;
  value?: DataView;
}

interface MinimalBleDevice {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (id: number | string) => Promise<{
        getCharacteristic: (id: number | string) => Promise<MinimalBleCharacteristic>;
      }>;
    }>;
    disconnect: () => void;
  };
  addEventListener?: (ev: string, fn: () => void) => void;
}

export interface HardwareHandle {
  mode: ControlProject['connectionMode'];
  label: string;
  send: (rawMessage: string, ending: LineEnding) => Promise<void>;
  disconnect: () => Promise<void>;
}

/**
 * Connects over Web Serial API (works with USB Arduino AND OS-paired HC-05 Bluetooth COM ports).
 */
export async function connectSerial(
  baudRate: number,
  onReceive: (text: string) => void,
  onClose: () => void
): Promise<HardwareHandle> {
  if (!isSerialSupported()) {
    throw new Error('Web Serial is supported in Chrome or Edge on desktop. You can also try Test Mode.');
  }
  const serial = (navigator as unknown as { serial: { requestPort: () => Promise<MinimalSerialPort> } }).serial;
  const port = await serial.requestPort();
  await port.open({ baudRate });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let closed = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

  // Read loop for incoming responses from Arduino / HC-05
  if (port.readable) {
    reader = port.readable.getReader();
    (async () => {
      let buffer = '';
      try {
        while (!closed && reader) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              if (line.trim()) onReceive(line.trim());
            }
          }
        }
      } catch {
        // port closed or unplugged
      } finally {
        if (buffer.trim()) onReceive(buffer.trim());
        if (!closed) {
          closed = true;
          onClose();
        }
      }
    })();
  }

  return {
    mode: 'serial',
    label: `Serial @ ${baudRate} baud`,
    async send(rawMessage: string, ending: LineEnding) {
      if (!port.writable) throw new Error('Serial port is not writable.');
      const writer = port.writable.getWriter();
      try {
        await writer.write(encoder.encode(formatOutgoing(rawMessage, ending)));
      } finally {
        writer.releaseLock();
      }
    },
    async disconnect() {
      closed = true;
      try {
        await reader?.cancel();
      } catch {
        // ignore cancel error
      }
      try {
        reader?.releaseLock();
      } catch {
        // ignore
      }
      try {
        await port.close();
      } catch {
        // ignore
      }
      onClose();
    },
  };
}

/**
 * Connects over Web Bluetooth API (HM-10, AT-09, ESP32 BLE UART modules).
 */
export async function connectBleUart(
  onReceive: (text: string) => void,
  onClose: () => void
): Promise<HardwareHandle> {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth requires Chrome/Edge over HTTPS. For classic HC-05, pick "HC-05 / Serial".');
  }
  const bt = (
    navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          acceptAllDevices?: boolean;
          optionalServices: (number | string)[];
        }) => Promise<MinimalBleDevice>;
      };
    }
  ).bluetooth;

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_UART_SERVICES,
  });

  if (!device.gatt) {
    throw new Error('Selected Bluetooth device does not support GATT UART.');
  }

  device.addEventListener?.('gattserverdisconnected', () => onClose());
  const server = await device.gatt.connect();

  let txChar: MinimalBleCharacteristic | null = null;
  let rxChar: MinimalBleCharacteristic | null = null;

  for (const svcId of BLE_UART_SERVICES) {
    try {
      const svc = await server.getPrimaryService(svcId);
      for (const txId of BLE_TX_CHARS) {
        try {
          txChar = await svc.getCharacteristic(txId);
          break;
        } catch {
          // try next characteristic
        }
      }
      for (const rxId of BLE_RX_CHARS) {
        try {
          rxChar = await svc.getCharacteristic(rxId);
          break;
        } catch {
          // try next characteristic
        }
      }
      if (txChar) break;
    } catch {
      // try next service
    }
  }

  if (!txChar) {
    device.gatt.disconnect();
    throw new Error('No UART write characteristic found on this BLE device (expected HM-10 FFE0 or Nordic UART).');
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  if (rxChar?.startNotifications && rxChar.addEventListener) {
    try {
      await rxChar.startNotifications();
      rxChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
        const target = ev.target as MinimalBleCharacteristic | null;
        if (target?.value) {
          const text = decoder.decode(target.value).trim();
          if (text) onReceive(text);
        }
      });
    } catch {
      // notifications optional
    }
  }

  return {
    mode: 'bt-ble',
    label: device.name || 'BLE Module',
    async send(rawMessage: string, ending: LineEnding) {
      const bytes = encoder.encode(formatOutgoing(rawMessage, ending));
      // Chunk to 20 bytes for classic BLE MTU compatibility
      for (let i = 0; i < bytes.length; i += 20) {
        const chunk = bytes.slice(i, i + 20);
        if (txChar?.writeValueWithoutResponse) {
          await txChar.writeValueWithoutResponse(chunk);
        } else if (txChar?.writeValue) {
          await txChar.writeValue(chunk);
        }
      }
    },
    async disconnect() {
      try {
        device.gatt?.disconnect();
      } catch {
        // ignore
      }
      onClose();
    },
  };
}

/**
 * Connects over WebSocket to an ESP32/ESP8266 Wi-Fi server.
 */
export async function connectWebSocket(
  url: string,
  onReceive: (text: string) => void,
  onClose: () => void
): Promise<HardwareHandle> {
  const trimmed = url.trim();
  if (!/^wss?:\/\/.+/i.test(trimmed)) {
    throw new Error('Enter a valid WebSocket URL starting with ws:// or wss:// (e.g. ws://192.168.4.1:81/).');
  }

  const ws = new WebSocket(trimmed);

  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      try {
        ws.close();
      } catch {
        // ignore
      }
      reject(new Error('WebSocket connection timed out. Check your ESP IP and Wi-Fi network.'));
    }, 6000);

    ws.onopen = () => {
      window.clearTimeout(timer);
      resolve();
    };
    ws.onerror = () => {
      window.clearTimeout(timer);
      reject(
        new Error(
          'Could not connect. On HTTPS pages, browsers may block local ws:// addresses unless using wss:// or running Forge locally.'
        )
      );
    };
  });

  ws.onmessage = (ev) => {
    const text = typeof ev.data === 'string' ? ev.data.trim() : '[binary data]';
    if (text) onReceive(text);
  };
  ws.onclose = () => onClose();

  return {
    mode: 'wifi-ws',
    label: trimmed.replace(/^wss?:\/\//i, ''),
    async send(rawMessage: string, ending: LineEnding) {
      if (ws.readyState !== WebSocket.OPEN) {
        throw new Error('WebSocket is no longer connected.');
      }
      ws.send(formatOutgoing(rawMessage, ending));
    },
    async disconnect() {
      try {
        ws.close();
      } catch {
        // ignore
      }
      onClose();
    },
  };
}

/**
 * Configures an HTTP GET/POST link to an ESP32/ESP8266 Wi-Fi web server.
 */
export function connectHttpEndpoint(
  urlTemplate: string,
  method: 'GET' | 'POST',
  onReceive: (text: string) => void,
  onClose: () => void
): HardwareHandle {
  const trimmed = urlTemplate.trim();
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new Error('Enter a valid URL starting with http:// or https:// (use {MSG} as the message placeholder).');
  }
  return {
    mode: 'wifi-http',
    label: `${method} ${trimmed.replace(/^https?:\/\//i, '').slice(0, 28)}`,
    async send(rawMessage: string) {
      const encoded = encodeURIComponent(rawMessage);
      if (method === 'GET') {
        const target = trimmed.includes('{MSG}')
          ? trimmed.replace('{MSG}', encoded)
          : `${trimmed}${trimmed.includes('?') ? '&' : '?'}msg=${encoded}`;
        const res = await fetch(target, { method: 'GET' });
        const text = (await res.text()).trim();
        if (text) onReceive(text.slice(0, 120));
      } else {
        const target = trimmed.replace('{MSG}', encoded);
        const res = await fetch(target, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: rawMessage,
        });
        const text = (await res.text()).trim();
        if (text) onReceive(text.slice(0, 120));
      }
    },
    async disconnect() {
      onClose();
    },
  };
}

/**
 * Collects every distinct command message defined in the active project so we can
 * auto-generate clean Arduino (HC-05) or ESP32 (Wi-Fi) starter code for students.
 */
export function extractProjectCommands(project: ControlProject): string[] {
  const cmds = new Set<string>();
  for (const w of project.widgets) {
    if (w.kind === 'button') {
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

export function generateArduinoSketch(project: ControlProject): string {
  const commands = extractProjectCommands(project);
  const sliderWidgets = project.widgets.filter((w) => w.kind === 'slider');

  const ifBlocks = commands
    .map(
      (cmd, idx) =>
        `  ${idx === 0 ? 'if' : 'else if'} (cmd == "${cmd.replace(/"/g, '\\"')}") {\n    // TODO: Add hardware action for "${cmd.replace(/"/g, '\\"')}"\n    BTSerial.println("OK:${cmd.replace(/"/g, '\\"')}");\n  }`
    )
    .join('\n');

  const sliderBlocks = sliderWidgets
    .map((w) => {
      const tpl = w.messageTemplate || 'VAL:{VALUE}';
      const prefix = tpl.split('{VALUE}')[0] || '';
      if (!prefix) return '';
      return `  else if (cmd.startsWith("${prefix.replace(/"/g, '\\"')}")) {\n    int val = cmd.substring(${prefix.length}).toInt();\n    // TODO: Use val (${w.min ?? 0}..${w.max ?? 255}) for ${w.label}\n    BTSerial.print("SET:"); BTSerial.println(val);\n  }`;
    })
    .filter(Boolean)
    .join('\n');

  return `// Forge Controller — Arduino + HC-05 Bluetooth Sketch
// Project: ${project.name}
// Wiring: HC-05 TX -> Pin 10, HC-05 RX -> Pin 11 (use voltage divider!), VCC -> 5V, GND -> GND

#include <SoftwareSerial.h>

SoftwareSerial BTSerial(10, 11); // RX, TX
String cmd = "";

void setup() {
  Serial.begin(${project.baudRate});
  BTSerial.begin(${project.baudRate});
  Serial.println("Forge ready: ${project.name}");
}

void loop() {
  while (BTSerial.available()) {
    char c = BTSerial.read();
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
  Serial.println("RX <- " + cmd);
${ifBlocks || '  // Add buttons in Forge to generate handlers'}
${sliderBlocks}
}`;
}

export function generateEsp32Sketch(project: ControlProject): string {
  const commands = extractProjectCommands(project);
  const sliderWidgets = project.widgets.filter((w) => w.kind === 'slider');

  const ifBlocks = commands
    .map(
      (cmd, idx) =>
        `  ${idx === 0 ? 'if' : 'else if'} (cmd == "${cmd.replace(/"/g, '\\"')}") {\n    // TODO: Add hardware action for "${cmd.replace(/"/g, '\\"')}"\n    return "OK:${cmd.replace(/"/g, '\\"')}";\n  }`
    )
    .join('\n');

  const sliderBlocks = sliderWidgets
    .map((w) => {
      const tpl = w.messageTemplate || 'VAL:{VALUE}';
      const prefix = tpl.split('{VALUE}')[0] || '';
      if (!prefix) return '';
      return `  else if (cmd.startsWith("${prefix.replace(/"/g, '\\"')}")) {\n    int val = cmd.substring(${prefix.length}).toInt();\n    // TODO: Use val (${w.min ?? 0}..${w.max ?? 255}) for ${w.label}\n    return "SET:" + String(val);\n  }`;
    })
    .filter(Boolean)
    .join('\n');

  return `// Forge Controller — ESP32 Wi-Fi HTTP Server Sketch
// Project: ${project.name}
// Connect Forge using: Wi-Fi (HTTP GET) -> http://<ESP_IP>/cmd?msg={MSG}

#include <WiFi.h>
#include <WebServer.h>

const char* ssid = "YOUR_WIFI_NAME";
const char* password = "YOUR_WIFI_PASSWORD";

WebServer server(80);

String handleCommand(String cmd) {
  Serial.println("RX <- " + cmd);
${ifBlocks || '  // Add buttons in Forge to generate handlers'}
${sliderBlocks}
  return "UNKNOWN:" + cmd;
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("ESP IP: ");
  Serial.println(WiFi.localIP());

  server.on("/cmd", []() {
    String msg = server.arg("msg");
    String reply = handleCommand(msg);
    server.sendHeader("Access-Control-Allow-Origin", "*");
    server.send(200, "text/plain", reply);
  });

  server.begin();
}

void loop() {
  server.handleClient();
}`;
}
