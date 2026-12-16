import * as THREE from 'three';
import { formatUzs } from '../integrations/posContract';

const cache = new Map<string, THREE.CanvasTexture>();

/** Clean white boutique price tag card with big readable UZS price (512x192) */
export function getCleanPriceTagTexture(
  name: string,
  price: number,
  unit: 'kg' | 'dona',
  plu: string
): THREE.CanvasTexture {
  const key = `price:${name}:${price}:${unit}:${plu}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Crisp pure white rounded card
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 192);

  // Deep brand red top accent ribbon
  ctx.fillStyle = '#b8292f';
  ctx.fillRect(0, 0, 512, 22);

  // Subtle card border
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 186);

  // Product name (clean, dark charcoal)
  ctx.fillStyle = '#334155';
  ctx.font = '700 32px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 24), 22, 64, 468);

  // Big bold readable price
  ctx.fillStyle = '#b8292f';
  ctx.font = '800 58px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.fillText(formatUzs(price).replace(" so'm", ''), 22, 134, 330);

  // Unit & PLU pill on right
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(356, 98, 136, 66, 14);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 24px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`so'm/${unit}`, 424, 122, 124);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`PLU ${plu}`, 424, 149, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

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
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, canvas.height - 16, canvas.width, 16);

  ctx.fillStyle = textColor;
  ctx.font = '800 60px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 78, 700);

  ctx.fillStyle = accentColor;
  ctx.font = '700 26px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
  ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 138, 700);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Live dynamic POS monitor screen (512x320) */
export class PosMonitorCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.renderIdle(0, 0);
  }

  renderIdle(count: number, total: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#b8292f';
    ctx.fillRect(0, 0, 512, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText("OKA GO'SHT • AYNEX POS", 20, 36);

    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('KASSA #01', 492, 35);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 20px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(count > 0 ? 'ARAVACHA KASSAGA TAYYOR' : 'XUSH KELIBSIZ!', 24, 112);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(formatUzs(total), 24, 174);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 22px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(`Savatda: ${count} ta mahsulot`, 24, 224);

    ctx.fillStyle = '#27272a';
    ctx.fillRect(20, 256, 472, 44);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 20px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText('● PLU / Shtrix-kod skanerlashga tayyor', 32, 285);

    this.texture.needsUpdate = true;
  }

  renderScanning(itemName: string, scanned: number, totalUnits: number, runningTotal: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#16a34a';
    ctx.fillRect(0, 0, 512, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 25px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('AYNEX POS • SKANER', 20, 36);

    ctx.fillStyle = '#86efac';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(`SKANERLANDI: ${scanned} / ${totalUnits}`, 24, 102);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(itemName.slice(0, 28), 24, 146);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 42px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText(formatUzs(runningTotal), 24, 218);

    const ratio = totalUnits > 0 ? Math.min(1, scanned / totalUnits) : 1;
    ctx.fillStyle = '#27272a';
    ctx.fillRect(24, 258, 464, 24);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(24, 258, 464 * ratio, 24);

    this.texture.needsUpdate = true;
  }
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
