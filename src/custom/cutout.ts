/**
 * Cuts a product out of a photo, in the browser. The background is whatever colour touches the edge of
 * the picture, so it needs a photo in front of something plain: a wall, a table, a sheet of paper.
 */

export interface Cutout {
  /** Trimmed picture; colour goes on a little outside the outline, so that no background shines through */
  canvas: HTMLCanvasElement;
  /** 1 inside the product, 0 outside, one byte per pixel of the canvas */
  mask: Uint8Array;
}

const MAX_SIDE = 768;

export async function readPicture(file: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return c.getImageData(0, 0, canvas.width, canvas.height);
}

/** Background pixels: reached from the edge without a sudden step and without leaving the colours of the edge. */
export function findBackground(img: ImageData, tolerance: number): Uint8Array {
  const { width: w, height: h, data: d } = img;
  const bg = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] < 128) bg[i] = 1; // already cut out

  // the main colours of the edge, at most six
  const colours: Array<[number, number, number, number]> = [];
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  for (const i of edge) {
    if (bg[i]) continue;
    const near = colours.find((c) => Math.hypot(d[i * 4] - c[0], d[i * 4 + 1] - c[1], d[i * 4 + 2] - c[2]) < 30);
    if (near) near[3]++;
    else colours.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2], 1]);
  }
  const main = colours.filter((c) => c[3] > edge.length * 0.02).sort((a, b) => b[3] - a[3]).slice(0, 6);

  const far = tolerance * 1.6;
  const step = tolerance * 0.5;
  const fits = (i: number) => main.some((c) => Math.hypot(d[i * 4] - c[0], d[i * 4 + 1] - c[1], d[i * 4 + 2] - c[2]) < far);
  // a soft shadow is the same colour, only darker
  const shadow = (i: number) =>
    main.some((c) => {
      const k = [0, 1, 2].map((n) => (d[i * 4 + n] + 4) / (c[n] + 4));
      const [lo, hi] = [Math.min(...k), Math.max(...k)];
      return lo > 0.4 && hi < 1.05 && hi - lo < 0.05 + tolerance * 0.0008;
    });
  const queue: number[] = [];
  for (const i of edge) {
    if (bg[i] || fits(i)) {
      bg[i] = 1;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || bg[j]) continue;
      const jump = Math.hypot(d[i * 4] - d[j * 4], d[i * 4 + 1] - d[j * 4 + 1], d[i * 4 + 2] - d[j * 4 + 2]);
      if (jump < step && (fits(j) || shadow(j))) {
        bg[j] = 1;
        queue.push(j);
      }
    }
  }
  return bg;
}

/** Keeps the biggest piece only: crumbs, shadows and the corner of the table go away. */
function biggestPiece(inside: Uint8Array, w: number, h: number): Uint8Array {
  const label = new Int32Array(w * h);
  let best = 0;
  let bestSize = 0;
  let n = 0;
  for (let s = 0; s < w * h; s++) {
    if (!inside[s] || label[s]) continue;
    n++;
    const queue = [s];
    label[s] = n;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < w * h && inside[j] && !label[j]) {
          label[j] = n;
          queue.push(j);
        }
      }
    }
    if (queue.length > bestSize) [best, bestSize] = [n, queue.length];
  }
  return Uint8Array.from(label, (l) => (l === best && best > 0 ? 1 : 0));
}

/** One step of growing (value 1) or shrinking (value 0) the outline. */
function spread(m: Uint8Array, w: number, h: number, value: 0 | 1): Uint8Array {
  const out = m.slice();
  for (let i = 0; i < w * h; i++) {
    if (m[i] === value) continue;
    const x = i % w;
    const hit = (x > 0 && m[i - 1] === value) || (x < w - 1 && m[i + 1] === value) || (i >= w && m[i - w] === value) || (i + w < w * h && m[i + w] === value);
    if (hit) out[i] = value;
  }
  return out;
}

/** Returns null when nothing is left, or when there is no background at all to remove. */
export function cutOut(img: ImageData, tolerance: number): Cutout | null {
  const { width: w, height: h } = img;
  let m = Uint8Array.from(findBackground(img, tolerance), (b) => 1 - b);
  // opening and closing smooth the outline, then one pixel less removes the mixed colours of the edge
  for (const v of [0, 0, 1, 1, 1, 1, 0, 0, 0] as const) m = new Uint8Array(spread(m, w, h, v));
  m = new Uint8Array(biggestPiece(m, w, h));

  let [x0, y0, x1, y1, size] = [w, h, -1, -1, 0];
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    const x = i % w;
    const y = (i / w) | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    size++;
  }
  if (size < w * h * 0.01) return null;

  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const mask = new Uint8Array(cw * ch);
  const out = new ImageData(cw, ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const from = (y + y0) * w + x + x0;
      const to = y * cw + x;
      mask[to] = m[from];
      if (m[from]) out.data.set(img.data.subarray(from * 4, from * 4 + 3), to * 4);
      out.data[to * 4 + 3] = 255;
    }
  }
  bleed(out, mask);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  return { canvas, mask };
}

/** Outside the outline every pixel gets the colour of the nearest product pixel. */
function bleed({ data, width: w, height: h }: ImageData, mask: Uint8Array): void {
  const done = mask.slice();
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++) if (done[i]) queue.push(i);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || done[j]) continue;
      done[j] = 1;
      data.copyWithin(j * 4, i * 4, i * 4 + 3);
      queue.push(j);
    }
  }
}
