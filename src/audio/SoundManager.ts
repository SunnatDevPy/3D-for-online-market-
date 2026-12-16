import { onSettings, settings } from '../core/settings';
import { StreetSound } from './StreetSound';

/**
 * Zero-dependency Web Audio API procedural sound effects
 * (basket drop pop, footsteps, barcode scanner beep, register chime).
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private _muted = false;
  /** Everything goes through here: the volume of the settings */
  private out: GainNode | null = null;
  /** Everything that sounds on and on goes through here */
  private master: GainNode | null = null;
  /** Cars, fountain and aeroplane; null until the shopper has clicked something */
  street: StreetSound | null = null;

  constructor() {
    onSettings(() => this.out?.gain.setTargetAtTime(this.loudness(), this.ctx!.currentTime, 0.04));
    // silent while the page is behind another one
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else if (!this._muted) void this.ctx.resume();
    });
  }

  /** Ears hear steps of loudness evenly when the gain grows with the square; 80 is as loud as it was made */
  private loudness(): number {
    return (settings().volume / 80) ** 2;
  }

  /** Browsers allow sound only after a click: call it from one. */
  start(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.street) return;
    this.master = ctx.createGain();
    // keeps several engines and the aeroplane together from crackling
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    this.master.gain.value = 1.7;
    this.master.connect(limit).connect(this.out!);
    this.street = new StreetSound(ctx, this.master);
  }

  /** How loud the lasting sounds are right now, 0 to 1; for the tests */
  async level(seconds = 0.5): Promise<number> {
    if (!this.ctx || !this.master) return 0;
    const ear = this.ctx.createAnalyser();
    ear.fftSize = 2048;
    this.master.connect(ear);
    const d = new Float32Array(ear.fftSize);
    let [sum, n] = [0, 0];
    for (const end = performance.now() + seconds * 1000; performance.now() < end; ) {
      await new Promise((r) => setTimeout(r, 40));
      ear.getFloatTimeDomainData(d);
      for (const v of d) sum += v * v;
      n += d.length;
    }
    this.master.disconnect(ear);
    return Math.sqrt(sum / n);
  }

  get muted(): boolean {
    return this._muted;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this._muted ? 0 : 1.7, this.ctx.currentTime, 0.05);
    this.start();
    return this._muted;
  }

  private ensureContext(): AudioContext | null {
    if (this._muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.loudness();
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playPick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playBasketDrop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** snow: it creaks under the shoes */
  playFootstep(snow = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (snow) {
      const tone = 2300 + Math.random() * 500;
      this.hiss(ctx, now, 0.09, tone, tone * 0.55, 0.035, 1.6);
      this.hiss(ctx, now + 0.07, 0.07, tone * 0.8, tone * 0.5, 0.025, 2.2);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);

    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.out!);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** The latch and the dull body of a car door */
  playCarDoor(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.hiss(ctx, now, 0.05, 3200, 1800, 0.07, 2);
    if (!opening) {
      this.thud(ctx, now + 0.02, 85, 0.34);
      this.thud(ctx, now + 0.05, 150, 0.14);
    }
  }

  /** Two tones together, as a car has them */
  playHorn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.02);
    gain.gain.setValueAtTime(0.07, now + 0.3);
    gain.gain.linearRampToValueAtTime(0, now + 0.38);
    gain.connect(this.out!);
    for (const tone of [405, 510]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = tone;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  /** Clothes on the way up, shoes on the way down */
  playJump(landed: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!landed) this.hiss(ctx, now, 0.16, 500, 1300, 0.05);
    else {
      this.thud(ctx, now, 115, 0.16);
      this.thud(ctx, now + 0.035, 95, 0.1);
    }
  }

  /** A pack slides over the steel of the till, or meat is put on the scale */
  playSlide(weighed: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.hiss(ctx, now, 0.2, 900, 2600, 0.035);
    if (weighed) this.thud(ctx, now + 0.12, 140, 0.16);
  }

  /** The short dry "tit" of the scanner at a till: one clean tone from a tiny speaker */
  playScannerBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const end = now + 0.085;
    const box = ctx.createBiquadFilter();
    box.type = 'bandpass';
    box.frequency.value = 2730;
    box.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.003);
    gain.gain.setValueAtTime(0.2, end - 0.008);
    gain.gain.linearRampToValueAtTime(0, end);
    box.connect(gain).connect(this.out!);
    for (const [type, tone, loud] of [['sine', 2730, 1], ['square', 2730, 0.22]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = tone;
      const part = ctx.createGain();
      part.gain.value = loud;
      osc.connect(part).connect(box);
      osc.start(now);
      osc.stop(end + 0.01);
    }
  }

  /** Noise through a filter that slides from one tone to another: wheels on a rail, air, rubber */
  private hiss(ctx: AudioContext, at: number, length: number, from: number, to: number, loud: number, q = 1.2): void {
    const n = ctx.createBufferSource();
    const size = Math.ceil(ctx.sampleRate * length);
    n.buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = n.buffer.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = Math.random() * 2 - 1;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(loud, at + length * 0.25);
    g.gain.linearRampToValueAtTime(loud * 0.7, at + length * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, at + length);
    n.connect(f).connect(g).connect(this.out!);
    n.start(at);
  }

  private thud(ctx: AudioContext, at: number, tone: number, loud: number): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(tone, at);
    o.frequency.exponentialRampToValueAtTime(tone * 0.45, at + 0.11);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(loud, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    o.connect(g).connect(this.out!);
    o.start(at);
    o.stop(at + 0.15);
  }

  /** Glass door of a fridge: the rubber lets go and the pane slides; closing ends with a soft knock. */
  playDoorToggle(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (opening) this.thud(ctx, now, 190, 0.16);
    this.hiss(ctx, now + 0.03, 0.34, opening ? 900 : 1500, opening ? 1700 : 800, 0.1);
    if (!opening) this.thud(ctx, now + 0.33, 150, 0.22);
  }

  /** The door to the street: an electric motor, rollers on the rail and a knock at the end. */
  playAutoDoor(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const motor = ctx.createOscillator();
    const soft = ctx.createBiquadFilter();
    const g = ctx.createGain();
    motor.type = 'sawtooth';
    soft.type = 'lowpass';
    soft.frequency.value = 520;
    motor.frequency.setValueAtTime(70, now);
    motor.frequency.linearRampToValueAtTime(opening ? 150 : 135, now + 0.25);
    motor.frequency.linearRampToValueAtTime(62, now + 0.95);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.1);
    g.gain.linearRampToValueAtTime(0.0001, now + 0.95);
    motor.connect(soft).connect(g).connect(this.out!);
    motor.start(now);
    motor.stop(now + 1);
    this.hiss(ctx, now, 0.95, opening ? 600 : 1100, opening ? 1200 : 500, 0.13, 0.8);
    this.thud(ctx, now + 0.9, opening ? 120 : 95, opening ? 0.14 : 0.24);
  }

  playPaymentSuccess(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.out!);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}
