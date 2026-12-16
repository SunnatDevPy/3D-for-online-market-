/**
 * Copies the Blender output into public/assets: GLB as is, sheets as WebP in two sizes
 * (tex/ for computers, tex-small/ for phones).
 * Usage: npm run assets   (after blender/build_shop.py)
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.resolve('blender/build');
const OUT = path.resolve('public/assets');

/** name: [full size px wide, phone px wide, quality] */
const SHEETS = {
  wood: [2048, 1024, 88],
  wood_nr: [1024, 512, 90],
  floor: [2048, 1024, 88],
  floor_rough: [1024, 512, 85],
  products: [3070, 1535, 90],
  products_nr: [3070, 1024, 90],
  dairy: [3072, 1536, 88],
  dairy_nr: [1536, 768, 88],
  cheese: [3072, 1536, 88],
  cheese_nr: [2048, 768, 88],
  fresh: [3072, 1536, 88],
  fresh_nr: [2048, 1024, 88],
  meat: [2048, 1024, 88],
  meat_nr: [2048, 1024, 88],
  dry: [3072, 1536, 88],
  dry_nr: [1536, 768, 88],
  bread: [3072, 1536, 88],
  bread_nr: [2048, 768, 88],
  rulet: [2048, 1024, 88],
  rulet_nr: [2048, 768, 88],
  people: [2304, 1152, 88],
  people_nr: [2304, 1152, 88],
  wicker: [512, 256, 86],
  ornament: [1024, 512, 88],
  concrete: [1024, 512, 86],
  subway: [1024, 512, 86],
  pavement: [1024, 512, 86],
  granite: [1024, 512, 86],
  awning: [2048, 1024, 86],
  asphalt: [1024, 512, 86],
  grass: [1024, 512, 84],
  backdrop: [4096, 2048, 86],
  facade: [1024, 512, 97],
  tower_a: [512, 256, 97],
  tower_b: [512, 256, 97],
  shopfronts: [2048, 1024, 97],
  leaves: [1024, 512, 88],
  lm_floor: [1024, 1024, 94],
  lm_walls: [2048, 1024, 94],
  lm_ceiling: [256, 256, 94],
  lm_fridge: [2048, 1024, 94],
  lm_fridges: [2048, 1024, 94],
  lm_counters: [2048, 1024, 94],
  lm_dry: [2048, 1024, 94],
  lm_bakery: [2048, 1024, 94],
  lm_outside: [2048, 1024, 92],
  lm_street: [2048, 2048, 92],
  lm_city: [2048, 1024, 90],
  lm_district: [2048, 1024, 90]
};

let total = 0;
for (const [dir, k] of [['tex', 0], ['tex-small', 1]]) {
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  let sum = 0;
  for (const [name, spec] of Object.entries(SHEETS)) {
    const picture = sharp(path.join(SRC, `${name}.png`));
    if (name !== 'leaves') picture.removeAlpha(); // only the leaves have holes
    const info = await picture
      .resize({ width: spec[k], withoutEnlargement: true, kernel: 'lanczos3' })
      .webp({ quality: spec[2], smartSubsample: true, effort: 5 })
      .toFile(path.join(OUT, dir, `${name}.webp`));
    sum += info.size;
  }
  console.log(dir, (sum / 1024 / 1024).toFixed(2), 'MB');
  total += sum;
}
/**
 * The same model in fewer bytes: corners that are alike are stored once, directions take 3 bytes instead of 12 and
 * places are rounded to a quarter of a millimetre, so that the server can squeeze them better.
 */
function slim(from, to) {
  const file = fs.readFileSync(from);
  const n = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + n));
  const bin = file.subarray(28 + n);
  const KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    if (v.byteStride || a.sparse) throw new Error('unexpected layout');
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const size = a.count * WIDE[a.type] * KIND[a.componentType].BYTES_PER_ELEMENT;
    return { a, data: new KIND[a.componentType](Uint8Array.from(bin.subarray(start, start + size)).buffer) };
  };
  const [accessors, views, parts] = [[], [], []];
  let length = 0;
  const write = (data, target, accessor) => {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target, ...accessor.stride });
    parts.push(bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4));
    length += Math.ceil(bytes.length / 4) * 4;
    delete accessor.stride;
    return accessors.push({ ...accessor, bufferView: views.length - 1 }) - 1;
  };
  for (const mesh of json.meshes) {
    for (const p of mesh.primitives) {
      if (p.targets) throw new Error('unexpected shape keys');
      const sets = Object.entries(p.attributes).map(([name, i]) => {
        const { a, data } = read(i);
        const wide = WIDE[a.type];
        if (name === 'POSITION') return { name, a, wide, step: wide, data: data.map((v) => Math.round(v * 4096) / 4096) };
        if (name !== 'NORMAL') return { name, a, wide, step: wide, data };
        const small = new Int8Array(a.count * 4); // glTF wants every corner to begin at a multiple of 4 bytes
        for (let k = 0; k < a.count * 3; k++) small[Math.floor(k / 3) * 4 + (k % 3)] = Math.round(data[k] * 127);
        return { name, a: { componentType: 5120, normalized: true, type: 'VEC3' }, wide, step: 4, stride: { byteStride: 4 }, data: small };
      });
      const index = read(p.indices).data;
      const known = new Map();
      const keep = [];
      const next = Array.from(index, (i) => {
        const key = sets.map((s) => s.data.subarray(i * s.step, (i + 1) * s.step).join()).join('|');
        if (!known.has(key)) known.set(key, keep.push(i) - 1);
        return known.get(key);
      });
      const sorted = [];
      for (let t = 0; t < next.length; t += 3) if (next[t] !== next[t + 1] && next[t + 1] !== next[t + 2] && next[t] !== next[t + 2]) sorted.push(next[t], next[t + 1], next[t + 2]);
      for (const s of sets) {
        const data = new s.data.constructor(keep.length * s.step);
        keep.forEach((i, k) => data.set(s.data.subarray(i * s.step, (i + 1) * s.step), k * s.step));
        const { componentType, type, normalized } = s.a;
        const limits = {};
        if (s.name === 'POSITION') {
          for (const [k, best] of [['min', Math.min], ['max', Math.max]]) limits[k] = [0, 1, 2].map((c) => keep.reduce((m, _, i) => best(m, data[i * 3 + c]), data[c]));
        }
        p.attributes[s.name] = write(data, 34962, { componentType, type, count: keep.length, ...(normalized ? { normalized } : {}), ...limits, stride: s.stride });
      }
      const small = keep.length < 65536;
      p.indices = write(small ? Uint16Array.from(sorted) : Uint32Array.from(sorted), 34963, { componentType: small ? 5123 : 5125, type: 'SCALAR', count: sorted.length });
    }
  }
  Object.assign(json, { accessors, bufferViews: views, buffers: [{ byteLength: length }] });
  // directions in single bytes need this mark; three.js reads it without extra code
  for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = [...new Set([...(json[k] ?? []), 'KHR_mesh_quantization'])];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20);
  [0x46546c67, 2, 28 + text.length + length, text.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(to, Buffer.concat([head, text, mid, ...parts]));
  console.log(path.basename(to), (fs.statSync(from).size / 1e6).toFixed(1), '->', (fs.statSync(to).size / 1e6).toFixed(1), 'MB');
}

slim(path.join(SRC, 'room.glb'), path.join(OUT, 'room.glb'));
for (const f of ['products.glb', 'people.glb', 'crowd.glb']) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
console.log('jami', (total / 1024 / 1024).toFixed(2), 'MB');
