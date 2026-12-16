import * as THREE from 'three';

/** box: carton; round: bottle, jar, can, sausage; free: bread, meat, soft pack */
export type CustomShape = 'box' | 'round' | 'free';

export interface Outline {
  width: number;
  height: number;
  /** 1 inside the product */
  mask: Uint8Array;
}

/** What the outline of the product looks like most. */
export function guessShape({ width: w, height: h, mask }: Outline): CustomShape {
  let filled = 0;
  let uneven = 0;
  for (let y = 0; y < h; y++) {
    let [l, r, n] = [-1, -1, 0];
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (l < 0) l = x;
      r = x;
      n++;
    }
    filled += n;
    if (n) uneven += Math.abs(l + r - (w - 1)) / 2;
  }
  if (filled / (w * h) > 0.955) return 'box';
  return h > w * 1.15 && uneven / h < w * 0.035 ? 'round' : 'free';
}

/**
 * Turns the cut-out picture into a closed body, in metres, with its middle at 0 and the picture on +z.
 * UVs expect the picture as it is (flipY off); the back shows the same picture mirrored.
 */
export function buildShape(shape: CustomShape, outline: Outline, heightM: number, depthM: number): THREE.BufferGeometry {
  const widthM = (heightM * outline.width) / outline.height;
  if (shape === 'box') return buildBox(widthM, heightM, depthM);
  if (shape === 'round') return buildRound(outline, widthM, heightM);
  return buildFree(outline, widthM, heightM, depthM);
}

function buildBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // faces in order: +x, -x, +y, -y, +z, -z; the narrow ones take a thin strip next to their edge
  for (let i = 0; i < uv.count; i++) {
    const face = (i / 4) | 0;
    let u = uv.getX(i);
    let v = 1 - uv.getY(i);
    if (face === 0) u = 0.985 - 0.03 * u;
    else if (face === 1) u = 0.045 - 0.03 * u;
    else if (face === 2) v = 0.015 + 0.03 * v;
    else if (face === 3) v = 0.955 + 0.03 * v;
    uv.setXY(i, u, v);
  }
  return g;
}

/** A body turned around the middle line; its radius at every height is read from the outline. */
function buildRound({ width: w, height: h, mask }: Outline, widthM: number, heightM: number): THREE.BufferGeometry {
  const ROWS = 72;
  const SIDES = 40;
  const radius = Array.from({ length: ROWS + 1 }, (_, i) => {
    const y = Math.min(h - 1, Math.round((i / ROWS) * (h - 1)));
    let n = 0;
    for (let x = 0; x < w; x++) n += mask[y * w + x];
    return n / w / 2;
  });
  const smooth = radius.map((r, i) => (r * 2 + radius[Math.max(0, i - 1)] + radius[Math.min(ROWS, i + 1)]) / 4);

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const ring = (y: number, r: number, v: number) => {
    for (let k = 0; k <= SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      pos.push(Math.sin(a) * r * widthM, y, Math.cos(a) * r * widthM);
      // seen from the front this is exactly the photo
      uv.push(0.5 + Math.sin(a) * r * 0.97, v);
    }
  };
  ring(heightM / 2, 0, 0.004);
  smooth.forEach((r, i) => ring(heightM * (0.5 - i / ROWS), Math.max(r, 0.004), Math.min(0.996, Math.max(0.004, i / ROWS))));
  ring(-heightM / 2, 0, 0.996);
  const row = SIDES + 1;
  for (let i = 0; i < ROWS + 2; i++) {
    for (let k = 0; k < SIDES; k++) {
      const a = i * row + k;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  return finish(pos, uv, idx, row);
}

/** A cushion: thickest in the middle, closing towards the outline, the same on both sides. */
function buildFree(o: Outline, widthM: number, heightM: number, depthM: number): THREE.BufferGeometry {
  const CELLS = 84;
  const k = CELLS / Math.max(o.width, o.height);
  const nx = Math.max(8, Math.round(o.width * k));
  const ny = Math.max(8, Math.round(o.height * k));
  const inside = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= nx || y >= ny) return false;
    const px = Math.min(o.width - 1, Math.floor(((x + 0.5) / nx) * o.width));
    const py = Math.min(o.height - 1, Math.floor(((y + 0.5) / ny) * o.height));
    return o.mask[py * o.width + px] === 1;
  };
  const cell = Array.from({ length: nx * ny }, (_, i) => inside(i % nx, (i / nx) | 0));

  // distance of every corner of the grid to the outline
  const cols = nx + 1;
  const rows = ny + 1;
  const INF = 1e6;
  const dist = new Float32Array(cols * rows).fill(INF);
  const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < nx && y < ny && cell[y * nx + x];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (![[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].every(([a, b]) => filled(a, b))) dist[y * cols + x] = 0;
    }
  }
  const relax = (x: number, y: number, dx: number, dy: number) => {
    const [a, b] = [x + dx, y + dy];
    if (a < 0 || b < 0 || a >= cols || b >= rows) return;
    const i = y * cols + x;
    dist[i] = Math.min(dist[i], dist[b * cols + a] + Math.hypot(dx, dy));
  };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) relax(x, y, a, b);
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) relax(x, y, a, b);

  const most = dist.reduce((a, b) => Math.max(a, b), 1);
  let z = Float32Array.from(dist, (v) => {
    const t = Math.min(1, v / (most * 0.75));
    return Math.sqrt(1 - (1 - t) ** 2);
  });
  for (let pass = 0; pass < 3; pass++) {
    // rounds off the ridge that the plain distance leaves in the middle
    const next = z.slice();
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x;
        if (dist[i] > 0) next[i] = (z[i] * 2 + z[i - 1] + z[i + 1] + z[i - cols] + z[i + cols]) / 6;
      }
    }
    z = next;
  }

  // corners on the outline move to the average of their outline neighbours: no staircase
  const px = new Float32Array(cols * rows);
  const py = new Float32Array(cols * rows);
  const rim: Array<[number, number[]]> = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      px[i] = x;
      py[i] = y;
      if (dist[i] > 0) continue;
      const near: number[] = [];
      if (filled(x, y) !== filled(x, y - 1)) near.push(i + 1);
      if (filled(x - 1, y) !== filled(x - 1, y - 1)) near.push(i - 1);
      if (filled(x, y) !== filled(x - 1, y)) near.push(i + cols);
      if (filled(x, y - 1) !== filled(x - 1, y - 1)) near.push(i - cols);
      if (near.length >= 2) rim.push([i, near]);
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    const moved = rim.map(([i, near]) => [
      px[i] / 2 + near.reduce((s, j) => s + px[j], 0) / near.length / 2,
      py[i] / 2 + near.reduce((s, j) => s + py[j], 0) / near.length / 2
    ]);
    rim.forEach(([i], n) => ([px[i], py[i]] = moved[n]));
  }

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const index = new Map<number, number>();
  const vertex = (i: number, side: 1 | -1) => {
    const key = dist[i] === 0 ? i : i * 2 * side + cols * rows * 4 * side; // the rim is shared by both sides
    let n = index.get(key);
    if (n === undefined) {
      n = pos.length / 3;
      index.set(key, n);
      pos.push((px[i] / nx - 0.5) * widthM, (0.5 - py[i] / ny) * heightM, (side * z[i] * depthM) / 2);
      uv.push(px[i] / nx, py[i] / ny);
    }
    return n;
  };
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      if (!filled(x, y)) continue;
      const i = y * cols + x;
      for (const side of [1, -1] as const) {
        const [a, b, c, d] = [i, i + cols, i + cols + 1, i + 1].map((j) => vertex(j, side));
        if (side > 0) idx.push(a, b, c, a, c, d);
        else idx.push(a, c, b, a, d, c);
      }
    }
  }
  return finish(pos, uv, idx);
}

/** seam: vertices per ring when the first and the last one of a ring are the same place */
function finish(pos: number[], uv: number[], idx: number[], seam = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  if (seam) {
    for (let i = 0; i < n.count; i += seam) {
      const j = i + seam - 1;
      v.fromBufferAttribute(n, i).add(u.fromBufferAttribute(n, j)).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      n.setXYZ(j, v.x, v.y, v.z);
    }
  }
  // a corner whose triangles have no area has no direction; one such pixel would turn the whole picture black
  for (let i = 0; i < n.count; i++) {
    if (v.fromBufferAttribute(n, i).length() > 0.5) continue;
    v.fromBufferAttribute(g.getAttribute('position'), i).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
