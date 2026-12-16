/** Other people who are in the shop at this moment (see server/online.mjs). */

export interface Visitor {
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** "" when they gave none */
  name: string;
  /** The car of the car park they drive, -1: on foot */
  car: number;
}

export interface OnlineState {
  /** Everybody who has the shop open, you included. null: there is no server, so nobody can be counted. */
  count: number | null;
  /** The others, without you */
  others: Visitor[];
}

const SEND_MS = 250;
const NOBODY: OnlineState = { count: null, others: [] };

export class OnlineClient {
  state: OnlineState = NOBODY;
  /** Where you are, updated by the 3D loop */
  readonly me = { x: 0, z: 0, yaw: 0, car: -1, name: '' };
  private stream: EventSource | null = null;
  private key = '';
  private id = 0;
  private sent = '';
  private timer = 0;
  private listeners = new Set<() => void>();

  start(): void {
    if (this.stream) return;
    let connected = false;
    const stream = new EventSource('./api/online');
    this.stream = stream;
    stream.addEventListener('hello', (e) => {
      const m = JSON.parse((e as MessageEvent<string>).data) as { id: number; key: string };
      connected = true;
      this.id = m.id;
      this.key = m.key;
      this.sent = '';
    });
    stream.addEventListener('all', (e) => {
      const m = JSON.parse((e as MessageEvent<string>).data) as { n: number; p: Array<[number, number, number, number, string, number]> };
      this.set({
        count: m.n,
        others: m.p.filter((p) => p[0] !== this.id).map(([id, x, z, yaw, name, car]) => ({ id, x, z, yaw, name, car }))
      });
    });
    stream.onerror = () => {
      this.key = '';
      this.set(NOBODY);
      // the site can also run from plain files, without this server: then do not keep asking
      if (!connected) stream.close();
    };
    this.timer = window.setInterval(() => this.send(), SEND_MS);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.stream?.close();
    this.stream = null;
    this.key = '';
    this.set(NOBODY);
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(next: OnlineState): void {
    this.state = next;
    for (const fn of this.listeners) fn();
  }

  private send(): void {
    if (!this.key) return;
    const [x, z, yaw] = [this.me.x, this.me.z, this.me.yaw].map((v) => Math.round(v * 100) / 100);
    const body = JSON.stringify({ key: this.key, x, z, yaw, name: this.me.name, car: this.me.car });
    if (body === this.sent) return;
    this.sent = body;
    void fetch('./api/online/pose', { method: 'POST', body, keepalive: true }).catch(() => {
      this.sent = '';
    });
  }
}
