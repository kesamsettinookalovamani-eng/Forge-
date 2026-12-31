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

// Well-known BLE UART services (HM-10, AT-09, JDY-23/10, BT05, ESP32 Nordic UART, Microchip, DFRobot Bluno)
export const BLE_UART_SERVICES: (number | string)[] = [
  0xffe0, // HM-10 / HC-08 / AT-09 / BT05 / JDY-10
  0xfff0, // Common BLE serial / JDY-23 / generic IoT modules
  0xffe5, // Alternate HM-10 / dual-mode write service
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (ESP32 / nRF52 / MicroPython)
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip Transparent UART (RN4870 / IS1870)
  '0000dfb0-0000-1000-8000-00805f9b34fb', // DFRobot Bluno
  0x1800,
  0x180a,
];

const BLE_TX_CHARS: (number | string)[] = [
  0xffe1,
  0xffe2,
  0xffe9,
  0xfff2,
  0xfff1,
  '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000dfb1-0000-1000-8000-00805f9b34fb',
];

const BLE_RX_CHARS: (number | string)[] = [
  0xffe1,
  0xfff1,
  0xfff4,
  '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  '49535343-1e4d-4bd9-ba61-23c647249616',
  '0000dfb1-0000-1000-8000-00805f9b34fb',
];

interface MinimalSerialPort {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

interface MinimalBleCharacteristic {
  uuid?: string;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
    notify?: boolean;
    indicate?: boolean;
  };
  writeValueWithResponse?: (v: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (v: BufferSource) => Promise<void>;
  writeValue?: (v: BufferSource) => Promise<void>;
  startNotifications?: () => Promise<MinimalBleCharacteristic>;
  addEventListener?: (ev: string, fn: (e: Event) => void) => void;
  value?: DataView;
}

interface MinimalBleService {
  getCharacteristic: (id: number | string) => Promise<MinimalBleCharacteristic>;
  getCharacteristics?: () => Promise<MinimalBleCharacteristic[]>;
}

interface MinimalBleDevice {
  name?: string;
  id?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (id: number | string) => Promise<MinimalBleService>;
      getPrimaryServices?: () => Promise<MinimalBleService[]>;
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
    throw new Error('Web Serial is supported in Chrome or Edge on desktop.');
  }
  const serial = (navigator as unknown as { serial: { requestPort: () => Promise<MinimalSerialPort> } }).serial;
  const port = await serial.requestPort();
  await port.open({ baudRate });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let closed = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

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
 * Connects over Web Bluetooth API with broad auto-discovery for HM-10, AT-09, JDY, BT05,
 * ESP32 Nordic UART, Microchip UART, DFRobot Bluno, and custom BLE UART services.
 */
export async function connectBleUart(
  onReceive: (text: string) => void,
  onClose: () => void
): Promise<HardwareHandle> {
  if (!isBluetoothSupported()) {
    const err = new Error('Web Bluetooth is not supported in this browser.');
    err.name = 'NotSupportedError';
    throw err;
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
    const err = new Error('Selected Bluetooth device does not support GATT UART.');
    err.name = 'NotSupportedError';
    throw err;
  }

  let closedByUser = false;
  device.addEventListener?.('gattserverdisconnected', () => {
    if (!closedByUser) onClose();
  });

  // Connect (with 1 automatic retry if transient GATT drop happens)
  let server;
  try {
    server = await device.gatt.connect();
  } catch {
    await new Promise((r) => window.setTimeout(r, 250));
    server = await device.gatt.connect();
  }

  let txChar: MinimalBleCharacteristic | null = null;
  let rxChar: MinimalBleCharacteristic | null = null;

  // Pass 1: Look up known UART service/characteristic UUIDs
  for (const svcId of BLE_UART_SERVICES) {
    try {
      const svc = await server.getPrimaryService(svcId);
      if (!txChar) {
        for (const txId of BLE_TX_CHARS) {
          try {
            const c = await svc.getCharacteristic(txId);
            if (!c.properties || c.properties.write || c.properties.writeWithoutResponse) {
              txChar = c;
              break;
            }
          } catch {
            // try next characteristic
          }
        }
      }
      if (!rxChar) {
        for (const rxId of BLE_RX_CHARS) {
          try {
            const c = await svc.getCharacteristic(rxId);
            if (!c.properties || c.properties.notify || c.properties.indicate) {
              rxChar = c;
              break;
            }
          } catch {
            // try next characteristic
          }
        }
      }
      if (txChar && rxChar) break;
    } catch {
      // try next service
    }
  }

  // Pass 2: Fallback auto-discovery across all permitted services on custom BLE modules
  if (!txChar && server.getPrimaryServices) {
    try {
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        if (!svc.getCharacteristics) continue;
        try {
          const chars = await svc.getCharacteristics();
          for (const c of chars) {
            if (!txChar && (c.properties?.write || c.properties?.writeWithoutResponse)) {
              txChar = c;
            }
            if (!rxChar && (c.properties?.notify || c.properties?.indicate)) {
              rxChar = c;
            }
          }
          if (txChar && rxChar) break;
        } catch {
          // skip unreadable service
        }
      }
    } catch {
      // ignore if enumeration blocked
    }
  }

  if (!txChar) {
    closedByUser = true;
    try {
      device.gatt.disconnect();
    } catch {
      // ignore
    }
    const err = new Error(
      'Connected, but no writable UART characteristic was found on this module. Make sure it is a BLE UART device (HM-10, AT-09, JDY-23, or ESP32 BLE UART).'
    );
    err.name = 'NotSupportedError';
    throw err;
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
      // RX notifications optional — TX still works
    }
  }

  return {
    mode: 'bt-ble',
    label: device.name || 'Bluetooth Module',
    async send(rawMessage: string, ending: LineEnding) {
      if (!device.gatt?.connected) {
        throw new Error('Bluetooth device is disconnected.');
      }
      const bytes = encoder.encode(formatOutgoing(rawMessage, ending));
      // Chunk to 20 bytes for classic BLE MTU compatibility
      for (let i = 0; i < bytes.length; i += 20) {
        const chunk = bytes.slice(i, i + 20);
        // Check actual characteristic properties before choosing write method
        if (txChar?.properties?.writeWithoutResponse && txChar.writeValueWithoutResponse) {
          await txChar.writeValueWithoutResponse(chunk);
        } else if (txChar?.properties?.write && txChar.writeValueWithResponse) {
          await txChar.writeValueWithResponse(chunk);
        } else if (txChar?.writeValue) {
          await txChar.writeValue(chunk);
        } else if (txChar?.writeValueWithoutResponse) {
          await txChar.writeValueWithoutResponse(chunk);
        }
      }
    },
    async disconnect() {
      closedByUser = true;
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
