import * as THREE from 'three';
import { formatUzs } from '../integrations/posContract';

const cache = new Map<string, THREE.CanvasTexture>();

/** Stylized brand sign card (max 1024px) */
export function getCozySignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  textColor = '#ffffff'
): THREE.CanvasTexture {
  const key = `sign:${title}:${subtitle}:${bgColor}:${accentColor}:${textColor}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 12;

  const draw = () => {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 768, 192);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 182, 768, 10);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(title, 384, 76, 700);
    ctx.fillStyle = accentColor;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(subtitle.toUpperCase(), 384, 142, 700);
    tex.needsUpdate = true;
  };
  draw();
  // once more when the web font has arrived
  void document.fonts?.ready.then(draw);
  cache.set(key, tex);
  return tex;
}

const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';

function screen(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { canvas, ctx: canvas.getContext('2d')!, texture };
}

/** The blue oval with the name, as on the aprons */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const w = h * 1.8;
  ctx.fillStyle = '#1c5fc0';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = h * 0.045;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h / 2, w * 0.44, h * 0.38, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${h * 0.48}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('OKA', x + w / 2, y + h * 0.67);
}

/** Screen that looks at the customer (1024 x 620) */
export class PosMonitorCanvas {
  private readonly view = screen(1024, 620);
  readonly texture = this.view.texture;
  private last: () => void = () => this.renderIdle(0, 0);

  constructor() {
    this.last();
    // drawn again in the shop's own font once that has arrived
    void Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Plus Jakarta Sans"`))).then(() => this.last());
  }

  private draw(label: string, name: string, sum: string, note: string, ratio: number | null): void {
    const { ctx } = this.view;
    ctx.fillStyle = '#f7f8f9';
    ctx.fillRect(0, 0, 1024, 620);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 128);
    drawLogo(ctx, 44, 26, 76);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#545b67';
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText('Kassa 1', 980, 76);
    ctx.fillStyle = '#c01f2a';
    ctx.fillRect(0, 126, 1024, 6);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#545b67';
    ctx.font = `600 36px ${FONT}`;
    ctx.fillText(label, 48, 208);
    ctx.fillStyle = '#1a1d23';
    ctx.font = `700 50px ${FONT}`;
    ctx.fillText(name, 48, 280, 928);
    ctx.fillStyle = '#c01f2a';
    ctx.font = `800 118px ${FONT}`;
    ctx.fillText(sum, 44, 436, 936);

    if (ratio !== null) {
      ctx.fillStyle = '#dfe2e6';
      ctx.fillRect(48, 490, 928, 18);
      ctx.fillStyle = '#12804a';
      ctx.fillRect(48, 490, 928 * ratio, 18);
    }
    ctx.fillStyle = '#545b67';
    ctx.font = `600 34px ${FONT}`;
    ctx.fillText(note, 48, 566);
    this.texture.needsUpdate = true;
  }

  renderIdle(count: number, total: number): void {
    this.last = () =>
      count > 0
        ? this.draw('Savatingiz', "To'lovga tayyor", formatUzs(total), `${count} ta mahsulot`, null)
        : this.draw('Salom!', 'Xush kelibsiz', "OKA GO'SHT", 'Mahsulotlarni lentaga qo\'ying', null);
    this.last();
  }

  renderScanning(itemName: string, scanned: number, totalUnits: number, runningTotal: number): void {
    this.last = () =>
      this.draw('Hozir o\'tdi', itemName, formatUzs(runningTotal), `${scanned} / ${totalUnits}`, totalUnits > 0 ? Math.min(1, scanned / totalUnits) : 1);
    this.last();
  }
}

/** Face of the card terminal: a lit screen and the keys under it (256 x 512) */
export function getCardTerminalTexture(): THREE.CanvasTexture {
  const cached = cache.get('terminal');
  if (cached) return cached;
  const { ctx, texture } = screen(256, 512);
  ctx.fillStyle = '#1d2026';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#eaf2fb';
  ctx.beginPath();
  ctx.roundRect(20, 26, 216, 176, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1c5fc0';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('Uzcard', 128, 84);
  ctx.fillText('Humo', 128, 124);
  ctx.fillStyle = '#545b67';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('Kartani tuting', 128, 172);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', ''];
  keys.forEach((k, n) => {
    const x = 22 + (n % 3) * 73;
    const y = 222 + Math.floor(n / 3) * 56;
    ctx.fillStyle = '#e9ebee';
    ctx.beginPath();
    ctx.roundRect(x, y, 66, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#1a1d23';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(k, x + 33, y + 32);
  });
  ['#c9323a', '#e5b02c', '#2c9a5c'].forEach((c, n) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(22 + n * 73, 452, 66, 40, 8);
    ctx.fill();
  });
  cache.set('terminal', texture);
  return texture;
}

/** Soft green ring on the floor where the shopper stands to pay */
export function getRingTexture(): THREE.CanvasTexture {
  const cached = cache.get('ring');
  if (cached) return cached;
  const { ctx, texture } = screen(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 126);
  for (const [at, a] of [[0, 0.1], [0.74, 0.2], [0.84, 0.34], [0.87, 1], [0.92, 1], [0.95, 0.3], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  cache.set('ring', texture);
  return texture;
}

/** Soft dark spot laid on the floor under the trolley. */
export function getSoftShadowTexture(): THREE.CanvasTexture {
  const cached = cache.get('soft-shadow');
  if (cached) return cached;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    g.addColorStop(t, `rgba(255,255,255,${(0.5 * Math.pow(Math.cos((t * Math.PI) / 2), 2)).toFixed(3)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  cache.set('soft-shadow', tex);
  return tex;
}

/** The plate with the working hours on the glass beside the door */
export function getHoursTexture(from: string, to: string, open: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 620;
  const g = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const text = (value: string, y: number, size: number, weight: number, color: string) => {
    g.fillStyle = color;
    g.font = `${weight} ${size}px 'Plus Jakarta Sans', sans-serif`;
    g.fillText(value, 240, y);
  };
  const draw = () => {
    g.fillStyle = '#fbfaf7';
    g.fillRect(0, 0, 480, 620);
    g.fillStyle = open ? '#13834b' : '#b9202a';
    g.fillRect(0, 0, 480, 210);
    g.textAlign = 'center';
    text(open ? 'OCHIQ' : 'YOPIQ', 142, 108, 800, '#ffffff');
    text('Ish vaqti', 300, 44, 600, '#5b616b');
    text(from, 408, 92, 800, '#16181d');
    text(to, 514, 92, 800, '#16181d');
    text('har kuni', 578, 36, 600, '#5b616b');
    t.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return t;
}
