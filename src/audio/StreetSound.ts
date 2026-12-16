import { settings } from '../core/settings';
import type { CarModel } from '../world/traffic';

interface Heard {
  x: number;
  z: number;
  v: number;
  model: CarModel;
  /** The shopper's own car: one hears it change gears */
  gears?: boolean;
}

/** From and to which speed each gear pulls, metres a second */
const GEARS = [
  [0, 6],
  [5, 11],
  [9.5, 17],
  [15, 26]
];
const RACER: Partial<Record<CarModel, true>> = { sport: true, poyga: true, kupe: true, amg: true, bmw_e30: true, bmw_e46: true, bmw_f90: true, bmw_g82: true };

interface Voice {
  engine: AudioBufferSourceNode;
  tone: BiquadFilterNode;
  engineGain: GainNode;
  tyreGain: GainNode;
  pan: StereoPannerNode;
  car: number;
}

/** Cars heard at the same time */
const VOICES = 5;
const REACH = 45;
const HEAVY: Partial<Record<CarModel, true>> = { furgon: true, samosval: true, avtobus: true };
/** Middle of the fountain, see src/scene/CityLife.tsx */
const FOUNTAIN = { x: -39, z: 47 };

/** One second of a running engine at 20 turns a second: four soft knocks a turn, none quite like the other. */
function engineLoop(ctx: AudioContext): AudioBuffer {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate, rate);
  const d = buffer.getChannelData(0);
  const knocks = 40;
  const force = Array.from({ length: knocks }, (_, i) => 0.75 + 0.25 * Math.sin(i * 2.4) * Math.cos(i * 1.1));
  for (let i = 0; i < rate; i++) {
    const t = i / rate;
    const k = Math.floor(t * knocks);
    const p = t * knocks - k;
    const knock = Math.exp(-5 * p) * Math.sin(2 * Math.PI * p * 2.5) * force[k % knocks];
    d[i] = 0.75 * knock + 0.3 * Math.sin(2 * Math.PI * knocks * t) + 0.12 * Math.sin(2 * Math.PI * knocks * 2 * t);
  }
  return buffer;
}

function noiseLoop(ctx: AudioContext): AudioBuffer {
  const n = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Sounds of the street, all made by the browser itself: engines, tyres, the fountain, the aeroplane. */
export class StreetSound {
  private out: GainNode;
  private muffle: BiquadFilterNode;
  private voices: Voice[] = [];
  private water: GainNode;
  private waterPan: StereoPannerNode;
  private jet: GainNode;
  private jetTone: BiquadFilterNode;
  private jetPan: StereoPannerNode;
  private whine: OscillatorNode;
  private whineGain: GainNode;
  private skidGain: GainNode;
  private skidFilterA: BiquadFilterNode;
  private skidFilterB: BiquadFilterNode;
  private noise: AudioBuffer;
  private ear = { x: 0, y: 1.6, z: 0, rx: 1, rz: 0 };
  private before = 0;

  constructor(
    private ctx: AudioContext,
    master: AudioNode
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 16000;
    this.muffle.connect(this.out).connect(master);
    const engine = engineLoop(ctx);
    const noise = (this.noise = noiseLoop(ctx));
    const loop = (buffer: AudioBuffer, at: number) => {
      const n = ctx.createBufferSource();
      n.buffer = buffer;
      n.loop = true;
      n.start(0, at);
      return n;
    };
    const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      f.Q.value = q;
      return f;
    };
    const silent = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      return g;
    };

    for (let i = 0; i < VOICES; i++) {
      const v: Voice = {
        engine: loop(engine, i * 0.17),
        tone: filter('lowpass', 500),
        engineGain: silent(),
        tyreGain: silent(),
        pan: ctx.createStereoPanner(),
        car: -1
      };
      v.engine.connect(v.tone).connect(v.engineGain).connect(v.pan);
      loop(noise, i * 0.31).connect(filter('bandpass', 750)).connect(v.tyreGain).connect(v.pan);
      v.pan.connect(this.muffle);
      this.voices.push(v);
    }

    this.water = silent();
    this.waterPan = ctx.createStereoPanner();
    loop(noise, 0.9).connect(filter('highpass', 1400)).connect(filter('lowpass', 6500)).connect(this.water).connect(this.waterPan).connect(this.muffle);

    this.jet = silent();
    this.jetTone = filter('bandpass', 500, 0.8);
    this.jetPan = ctx.createStereoPanner();
    loop(noise, 1.3).connect(this.jetTone).connect(this.jet).connect(this.jetPan).connect(this.muffle);
    this.whine = ctx.createOscillator();
    this.whine.type = 'triangle';
    this.whine.start();
    this.whineGain = silent();
    this.whine.connect(this.whineGain).connect(this.jetPan);

    // Dual-bandpass tire screech voice for handbrake drifting
    this.skidGain = silent();
    this.skidFilterA = filter('bandpass', 1280, 7.5);
    this.skidFilterB = filter('bandpass', 2450, 9.0);
    const skidSrc = loop(noise, 0.43);
    skidSrc.connect(this.skidFilterA).connect(this.skidGain);
    skidSrc.connect(this.skidFilterB).connect(this.skidGain);
    this.skidGain.connect(this.muffle);
  }

  private set(p: AudioParam, value: number, slow = 0.08): void {
    p.setTargetAtTime(value, this.ctx.currentTime, slow);
  }

  private side(x: number, z: number): number {
    const [dx, dz] = [x - this.ear.x, z - this.ear.z];
    return (0.8 * (dx * this.ear.rx + dz * this.ear.rz)) / Math.max(4, Math.hypot(dx, dz));
  }

  /** rx, rz: direction to the right of the shopper. The walls of the shop hold the street back, less so while the door is open. */
  listen(x: number, y: number, z: number, rx: number, rz: number, inside: boolean, doorOpen: boolean): void {
    this.ear = { x, y, z, rx, rz };
    this.set(this.out.gain, inside ? (doorOpen ? 0.6 : 0.3) : 1, 0.25);
    this.set(this.muffle.frequency, inside ? (doorOpen ? 1900 : 420) : 16000, 0.25);
    const d = Math.hypot(FOUNTAIN.x - x, FOUNTAIN.z - z);
    this.set(this.water.gain, d < 32 && !settings().snow ? 0.16 / (1 + (d / 4) ** 2) : 0, 0.2);
    this.set(this.waterPan.pan, this.side(FOUNTAIN.x, FOUNTAIN.z), 0.2);
  }

  cars(all: Heard[]): void {
    const near = all
      .map((c, i) => ({ c, i, d: Math.hypot(c.x - this.ear.x, c.z - this.ear.z) }))
      .filter((q) => q.d < REACH)
      .sort((a, b) => a.d - b.d)
      .slice(0, VOICES);
    // a car keeps its voice as long as it is heard
    for (const v of this.voices) if (!near.some((q) => q.i === v.car)) v.car = -1;
    for (const q of near) {
      let v = this.voices.find((o) => o.car === q.i);
      if (!v) {
        v = this.voices.find((o) => o.car < 0);
        if (!v) continue;
        v.car = q.i;
      }
      const heavy = HEAVY[q.c.model];
      const loud = (1 / (1 + (q.d / 7) ** 2)) * (1 - q.d / REACH);
      const gear = GEARS.find((g) => q.c.v < g[1]) ?? GEARS[3];
      const pace = q.c.gears ? 0.12 + (1.25 * (q.c.v - gear[0])) / (gear[1] - gear[0]) : q.c.v / 8.5;
      const racer = RACER[q.c.model];
      this.set(v.engine.playbackRate, (heavy ? 0.62 : racer ? 0.8 : 0.95) + (heavy ? 0.5 : racer ? 1.3 : 0.95) * pace, 0.12);
      this.set(v.tone.frequency, (heavy ? 260 : racer ? 420 : 340) + (racer ? 900 : 520) * pace, 0.12);
      this.set(v.engineGain.gain, loud * (heavy ? 0.42 : racer ? 0.32 : 0.24) * (0.55 + 0.45 * pace) * (q.c.gears ? 0.75 : 1));
      this.set(v.tyreGain.gain, loud * 0.2 * pace * pace * (heavy ? 1.4 : 1));
      this.set(v.pan.pan, this.side(q.c.x, q.c.z));
    }
    for (const v of this.voices) {
      if (v.car >= 0) continue;
      this.set(v.engineGain.gain, 0);
      this.set(v.tyreGain.gain, 0);
    }
  }

  /** The aeroplane whistles while it comes and rumbles when it has passed; null when there is none. */
  plane(at: { x: number; y: number; z: number } | null): void {
    if (!at) {
      this.before = 0;
      this.set(this.jet.gain, 0, 0.4);
      this.set(this.whineGain.gain, 0, 0.4);
      return;
    }
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    const now = this.ctx.currentTime;
    const { before, last } = { before: this.before, last: this.lastTime };
    this.before = d;
    this.lastTime = now;
    if (before && now > last) {
      const speed = Math.max(-90, Math.min(90, (before - d) / (now - last)));
      this.coming += (speed - this.coming) * Math.min(1, (now - last) * 4);
    } else if (!before) this.coming = 80;
    const loud = Math.min(1, (170 / d) ** 1.7);
    // stronger than in life, where 80 m a second changes the tone by a quarter only
    const doppler = 340 / (340 - 1.6 * this.coming);
    this.set(this.jetTone.frequency, 480 * doppler * doppler, 0.1);
    this.set(this.jet.gain, 0.6 * loud, 0.15);
    this.set(this.whine.frequency, 900 * doppler, 0.1);
    this.set(this.whineGain.gain, 0.02 * loud * (this.coming > 0 ? 1 : 0.35), 0.3);
    this.set(this.jetPan.pan, this.side(at.x, at.z), 0.1);
  }
  private coming = 80;
  private lastTime = 0;

  /** Air brake of the bus when it has come to its stop */
  brake(x: number, z: number): void {
    const d = Math.hypot(x - this.ear.x, z - this.ear.z);
    if (d > REACH) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16 / (1 + (d / 8) ** 2), now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    const p = this.ctx.createStereoPanner();
    p.pan.value = this.side(x, z);
    n.connect(f).connect(g).connect(p).connect(this.muffle);
    n.start(now, Math.random());
    n.stop(now + 0.75);
  }

  /** Continuous tire screech while handbrake-drifting or sliding hard (intensity 0..1) */
  skid(intensity: number, speed = 8): void {
    const level = intensity > 0.16 ? Math.min(1, (intensity - 0.14) * 1.15) : 0;
    const pitchScale = 0.86 + Math.min(0.42, speed / 32);
    this.set(this.skidFilterA.frequency, 1180 * pitchScale, 0.05);
    this.set(this.skidFilterB.frequency, 2280 * pitchScale, 0.05);
    this.set(this.skidGain.gain, level * 0.24, 0.045);
  }

  /** Short muffled suspension thud when a wheel strikes or drops off a curb (bordyur) */
  curbBump(strength: number): void {
    if (strength < 0.15) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105 + strength * 35, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.32, strength * 0.28), now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g).connect(this.muffle);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Metallic crunch + low thump when colliding with a traffic car or barrier */
  crash(impact: number): void {
    if (impact < 0.14) return;
    const now = this.ctx.currentTime;
    const mag = Math.min(1, impact);
    // Low chassis thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + mag * 40, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(mag * 0.42, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(og).connect(this.muffle);
    osc.start(now);
    osc.stop(now + 0.24);
    // Short filtered crunch noise
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 680 + mag * 500;
    f.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(mag * 0.3, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    n.connect(f).connect(ng).connect(this.muffle);
    n.start(now, Math.random());
    n.stop(now + 0.22);
  }
}
