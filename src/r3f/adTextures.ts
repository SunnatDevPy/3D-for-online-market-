import * as THREE from 'three';
import { ADS, type BoardId } from '../core/ads';

const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const cache = new Map<BoardId, THREE.CanvasTexture>();

/** Width to height of the picture on the side of the lorry, see blender/city.py */
const LORRY = 4.6 / 1.92;

/** Breaks a title into at most `most` lines that fit the board best. */
function wrap(title: string, most: number): string[] {
  const words = title.split(' ');
  if (most < 2 || words.length < 2) return [title];
  let best: string[] = [title];
  const longest = (l: string[]) => Math.max(...l.map((t) => t.length));
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    if (longest(two) < longest(best)) best = two;
  }
  return best;
}

/** Picture of an advertising board; the one for the lorry is laid on a model from Blender. */
export function getBoardTexture(id: BoardId, ratio = LORRY): THREE.CanvasTexture {
  const ready = cache.get(id);
  if (ready) return ready;
  const ad = ADS[id];
  const c = document.createElement('canvas');
  const long = ad.text ? 1280 : 640;
  c.width = ratio >= 1 ? long : Math.round(long * ratio);
  c.height = ratio >= 1 ? Math.round(long / ratio) : long;
  const g = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 12;
  if (id === 'furgon') t.flipY = false;

  const draw = () => {
    const [w, h] = [c.width, c.height];
    const fit = (value: string, weight: number, size: number, width: number) => {
      g.font = `${weight} ${size}px ${FONT}`;
      const real = g.measureText(value).width;
      if (real > width) g.font = `${weight} ${(size * width) / real}px ${FONT}`;
      return Math.min(size, (size * width) / real);
    };
    g.fillStyle = ad.background;
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = wrap(ad.title, ratio < 1 || ad.title.length > 14 ? 2 : 1);
    const widest = lines.reduce((a, b) => (a.length > b.length ? a : b));
    const size = fit(widest, 800, (h * (ad.text ? 0.5 : 0.7)) / lines.length, w * 0.86);
    const note = ad.text ? fit(ad.text, 700, h * 0.12, w * 0.84) : 0;
    const gap = ad.text ? note * 0.7 : 0;
    const total = size * 1.08 * lines.length + gap + note;
    let y = (h - total) / 2 + size * 0.54;
    g.fillStyle = ad.color;
    g.font = `800 ${size}px ${FONT}`;
    for (const line of lines) {
      g.fillText(line, w / 2, y);
      y += size * 1.08;
    }
    if (ad.text) {
      g.fillStyle = ad.accent ?? ad.color;
      g.font = `700 ${note}px ${FONT}`;
      g.fillText(ad.text, w / 2, y - size * 0.54 + gap + note / 2);
    }
    t.needsUpdate = true;
  };
  draw();
  // once more when the web font has arrived
  void document.fonts?.ready.then(draw);
  cache.set(id, t);
  return t;
}
