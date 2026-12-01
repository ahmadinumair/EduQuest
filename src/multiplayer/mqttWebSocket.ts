/**
 * Lightweight zero-dependency MQTT 3.1.1 over WebSocket client for browser environments.
 * Enables cross-device multiplayer relay on static hosts (e.g. Vercel) without Node polyfills.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeUtf8String(str: string): Uint8Array<ArrayBuffer> {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeVarInt(value: number): number[] {
  const out: number[] = [];
  let x = value;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function buildPacket(firstByte: number, bodyParts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
  let totalBody = 0;
  for (const part of bodyParts) totalBody += part.length;
  const lenBytes = encodeVarInt(totalBody);
  const packet = new Uint8Array(1 + lenBytes.length + totalBody);
  packet[0] = firstByte;
  packet.set(lenBytes, 1);
  let offset = 1 + lenBytes.length;
  for (const part of bodyParts) {
    packet.set(part, offset);
    offset += part.length;
  }
  return packet;
}

export class MqttWsClient {
  private ws: WebSocket | null = null;
  private buffer = new Uint8Array(0);
  private packetId = 1;
  private pingTimer: number | null = null;
  private connected = false;
  private closed = false;
  private onMessageCb: (topic: string, payload: string) => void;
  private onCloseCb: () => void;
  private pendingSubResolvers = new Map<number, () => void>();

  constructor(opts: {
    onMessage: (topic: string, payload: string) => void;
    onClose?: () => void;
  }) {
    this.onMessageCb = opts.onMessage;
    this.onCloseCb = opts.onClose || (() => {});
  }

  async connect(brokerUrl: string, clientId: string, timeoutMs = 4000): Promise<void> {
    this.closed = false;
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(brokerUrl, 'mqtt');
        ws.binaryType = 'arraybuffer';
      } catch (err) {
        reject(err);
        return;
      }

      this.ws = ws;

      const timer = globalThis.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.close();
        reject(new Error('MQTT connect timeout'));
      }, timeoutMs);

      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timer);
        this.close();
        reject(err instanceof Error ? err : new Error('MQTT connection failed'));
      };

      ws.onopen = () => {
        // Variable header: MQTT (0x00 0x04 M Q T T), proto level 4, clean session 0x02, keepalive 20s
        const varHeader = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, 0x14]);
        const idBytes = encodeUtf8String(clientId);
        ws.send(buildPacket(0x10, [varHeader, idBytes]));
      };

      ws.onmessage = async (event) => {
        let chunk: Uint8Array;
        if (event.data instanceof ArrayBuffer) {
          chunk = new Uint8Array(event.data);
        } else if (typeof Blob !== 'undefined' && event.data instanceof Blob) {
          chunk = new Uint8Array(await event.data.arrayBuffer());
        } else {
          return;
        }

        const merged = new Uint8Array(this.buffer.length + chunk.length);
        merged.set(this.buffer);
        merged.set(chunk, this.buffer.length);
        this.buffer = merged;

        this.drainBuffer(
          () => {
            if (settled) return;
            settled = true;
            globalThis.clearTimeout(timer);
            this.connected = true;
            this.startPing();
            resolve();
          },
          (code) => fail(new Error(`MQTT CONNACK refused: ${code}`))
        );
      };

      ws.onerror = () => {
        fail(new Error('MQTT WebSocket error'));
      };

      ws.onclose = () => {
        this.stopPing();
        const wasConnected = this.connected;
        this.connected = false;
        if (!settled) {
          fail(new Error('MQTT WebSocket closed before CONNACK'));
          return;
        }
        if (wasConnected && !this.closed) {
          this.onCloseCb();
        }
      };
    });
  }

  private drainBuffer(onConnAck: () => void, onConnRefused: (code: number) => void) {
    while (this.buffer.length >= 2) {
      let multiplier = 1;
      let remainingLength = 0;
      let idx = 1;
      let encodedByte = 0;
      let incomplete = false;

      do {
        if (idx >= this.buffer.length) {
          incomplete = true;
          break;
        }
        encodedByte = this.buffer[idx++];
        remainingLength += (encodedByte & 127) * multiplier;
        multiplier *= 128;
        if (idx > 5) {
          this.buffer = new Uint8Array(0);
          return;
        }
      } while ((encodedByte & 128) !== 0);

      if (incomplete) break;

      const headerLen = idx;
      const totalLen = headerLen + remainingLength;
      if (this.buffer.length < totalLen) break;

      const packet = this.buffer.subarray(0, totalLen);
      this.buffer = this.buffer.subarray(totalLen);

      const packetType = packet[0] >> 4;
      if (packetType === 2 && packet.length >= 4) {
        // CONNACK
        const returnCode = packet[3];
        if (returnCode === 0) onConnAck();
        else onConnRefused(returnCode);
      } else if (packetType === 3) {
        // PUBLISH
        const qos = (packet[0] >> 1) & 0x03;
        if (packet.length >= headerLen + 2) {
          const topicLen = (packet[headerLen] << 8) | packet[headerLen + 1];
          const topicStart = headerLen + 2;
          const topicEnd = topicStart + topicLen;
          const payloadStart = topicEnd + (qos > 0 ? 2 : 0);
          if (payloadStart <= packet.length) {
            const topic = textDecoder.decode(packet.subarray(topicStart, topicEnd));
            const payload = textDecoder.decode(packet.subarray(payloadStart));
            this.onMessageCb(topic, payload);
          }
        }
      } else if (packetType === 9 && packet.length >= headerLen + 2) {
        // SUBACK
        const pid = (packet[headerLen] << 8) | packet[headerLen + 1];
        const resolver = this.pendingSubResolvers.get(pid);
        if (resolver) {
          this.pendingSubResolvers.delete(pid);
          resolver();
        }
      }
    }
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = globalThis.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(new Uint8Array([0xc0, 0x00]));
      }
    }, 15000) as unknown as number;
  }

  private stopPing() {
    if (this.pingTimer !== null) {
      globalThis.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  async subscribe(topic: string, timeoutMs = 3000): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('MQTT not connected');
    }
    const pid = this.packetId;
    this.packetId = this.packetId >= 65535 ? 1 : this.packetId + 1;

    const varHeader = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicBytes = encodeUtf8String(topic);
    const qosByte = new Uint8Array([0x00]);
    this.ws.send(buildPacket(0x82, [varHeader, topicBytes, qosByte]));

    await new Promise<void>((resolve) => {
      const t = globalThis.setTimeout(() => {
        this.pendingSubResolvers.delete(pid);
        resolve();
      }, timeoutMs);
      this.pendingSubResolvers.set(pid, () => {
        globalThis.clearTimeout(t);
        resolve();
      });
    });
  }

  publish(topic: string, message: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const topicBytes = encodeUtf8String(topic);
    const rawMsg = textEncoder.encode(message);
    const msgBytes = new Uint8Array(rawMsg.length);
    msgBytes.set(rawMsg);
    this.ws.send(buildPacket(0x30, [topicBytes, msgBytes]));
  }

  isConnected(): boolean {
    return this.connected && Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  close() {
    this.closed = true;
    this.connected = false;
    this.stopPing();
    this.pendingSubResolvers.forEach((r) => r());
    this.pendingSubResolvers.clear();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00]));
        }
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
