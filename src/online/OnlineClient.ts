/** Other people who are in the shop/city at this moment (see server/online.mjs). */

export interface Visitor {
  id: number;
  x: number;
  z: number;
  yaw: number;
  /** "" when they gave none */
  name: string;
  /** The car of the car park they drive, -1: on foot */
  car: number;
  /** Active driven car model key (e.g. 'bmw_f90'), "" when on foot */
  model: string;
  /** Active driven car paint color key (e.g. 'marina'), "" when default */
  color: string;
  /** Short floating chat/emoji bubble text (auto-expires after 6s) */
  msg: string;
}

export interface ChatFeedItem {
  id: string;
  sender: string;
  text: string;
  self?: boolean;
  at: number;
}

export interface OnlineState {
  /** Everybody who has the shop open, you included. null: there is no server, so nobody can be counted. */
  count: number | null;
  /** The others, without you */
  others: Visitor[];
  /** Recent floating chat/emoji reactions */
  feed: ChatFeedItem[];
}

const SEND_MS = 250;
const CHAT_TTL_MS = 6000;
const NOBODY: OnlineState = { count: null, others: [], feed: [] };

type PoseTuple = [number, number, number, number, string, number, string?, string?, string?];

export class OnlineClient {
  state: OnlineState = NOBODY;
  /** Where you are, updated by the 3D loop */
  readonly me = { x: 0, z: 0, yaw: 0, car: -1, model: '', color: '', name: '', msg: '', msgUntil: 0 };
  private stream: EventSource | null = null;
  private key = '';
  private id = 0;
  private sent = '';
  private timer = 0;
  private listeners = new Set<() => void>();
  private lastMsgs = new Map<number, string>();
  private feed: ChatFeedItem[] = [];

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
      const m = JSON.parse((e as MessageEvent<string>).data) as { n: number; p: PoseTuple[] };
      const now = Date.now();
      const others: Visitor[] = m.p
        .filter((p) => p[0] !== this.id)
        .map(([id, x, z, yaw, name, car, model = '', color = '', msg = '']) => ({
          id,
          x,
          z,
          yaw,
          name,
          car,
          model,
          color,
          msg
        }));

      for (const o of others) {
        const prev = this.lastMsgs.get(o.id) ?? '';
        if (o.msg && o.msg !== prev) {
          this.pushFeed(o.name || `Mehmon ${o.id}`, o.msg, false);
        }
        this.lastMsgs.set(o.id, o.msg);
      }
      this.pruneFeed(now);
      this.set({ count: m.n, others, feed: [...this.feed] });
    });
    stream.onerror = () => {
      this.key = '';
      this.set(NOBODY);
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

  /** Broadcast a quick emoji or short chat line (shows above your head & in live feed) */
  sendChat(raw: string): void {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, 36);
    if (!text) return;
    this.me.msg = text;
    this.me.msgUntil = Date.now() + CHAT_TTL_MS;
    this.pushFeed(this.me.name || 'Siz', text, true);
    this.set({ ...this.state, feed: [...this.feed] });
    this.sent = '';
    this.send();
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private pushFeed(sender: string, text: string, self: boolean): void {
    const now = Date.now();
    this.feed.push({ id: `${now}-${Math.random().toString(36).slice(2, 6)}`, sender, text, self, at: now });
    if (this.feed.length > 5) this.feed.splice(0, this.feed.length - 5);
  }

  private pruneFeed(now: number): void {
    this.feed = this.feed.filter((item) => now - item.at < 9000);
  }

  private set(next: OnlineState): void {
    this.state = next;
    for (const fn of this.listeners) fn();
  }

  private send(): void {
    const now = Date.now();
    if (this.me.msg && now > this.me.msgUntil) {
      this.me.msg = '';
      this.me.msgUntil = 0;
    }
    if (this.feed.length > 0) {
      const before = this.feed.length;
      this.pruneFeed(now);
      if (this.feed.length !== before) this.set({ ...this.state, feed: [...this.feed] });
    }
    if (!this.key) return;
    const [x, z, yaw] = [this.me.x, this.me.z, this.me.yaw].map((v) => Math.round(v * 100) / 100);
    const body = JSON.stringify({
      key: this.key,
      x,
      z,
      yaw,
      name: this.me.name,
      car: this.me.car,
      model: this.me.model,
      color: this.me.color,
      msg: this.me.msg
    });
    if (body === this.sent) return;
    this.sent = body;
    void fetch('./api/online/pose', { method: 'POST', body, keepalive: true }).catch(() => {
      this.sent = '';
    });
  }
}
