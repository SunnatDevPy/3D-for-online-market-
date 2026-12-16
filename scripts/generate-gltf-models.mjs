import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const OUT_DIR = path.resolve(process.cwd(), 'public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

function colorize(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = g.attributes.position.count;
  const c = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!g.attributes.normal) g.computeVertexNormals();
  // Remove UV so all merged pieces have identical attributes
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

function buildMerged(parts) {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('Failed to merge geometries');
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Minimal self-contained GLB (glTF 2.0 binary) writer for a single colored low-poly mesh.
 * Produces standard, spec-compliant .glb files readable by Three.js GLTFLoader / Drei useGLTF
 * (and easily replaceable by any CC0 Draco .glb from Kenney.nl / Poly Pizza!).
 */
function writeGlb(filename, geometry) {
  const posAttr = geometry.attributes.position;
  const normAttr = geometry.attributes.normal;
  const colAttr = geometry.attributes.color;

  const posBytes = Buffer.from(posAttr.array.buffer, posAttr.array.byteOffset, posAttr.array.byteLength);
  const normBytes = Buffer.from(normAttr.array.buffer, normAttr.array.byteOffset, normAttr.array.byteLength);
  const colBytes = Buffer.from(colAttr.array.buffer, colAttr.array.byteOffset, colAttr.array.byteLength);

  const pad4 = (buf) => {
    const rem = buf.length % 4;
    return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem)]);
  };

  const pBuf = pad4(posBytes);
  const nBuf = pad4(normBytes);
  const cBuf = pad4(colBytes);
  const binChunk = Buffer.concat([pBuf, nBuf, cBuf]);

  geometry.computeBoundingBox();
  const min = geometry.boundingBox.min;
  const max = geometry.boundingBox.max;

  const gltf = {
    asset: { version: '2.0', generator: 'Aynex-Cozy-LowPoly-GLB' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: filename.replace('.glb', '') }],
    materials: [
      {
        name: 'CozyMatte',
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          metallicFactor: 0.06,
          roughnessFactor: 0.58
        }
      }
    ],
    meshes: [
      {
        name: filename.replace('.glb', ''),
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
              COLOR_0: 2
            },
            material: 0,
            mode: 4
          }
        ]
      }
    ],
    buffers: [{ byteLength: binChunk.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: pBuf.length, byteLength: normBytes.length, target: 34962 },
      { buffer: 0, byteOffset: pBuf.length + nBuf.length, byteLength: colBytes.length, target: 34962 }
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: posAttr.count,
        type: 'VEC3',
        min: [min.x, min.y, min.z],
        max: [max.x, max.y, max.z]
      },
      {
        bufferView: 1,
        componentType: 5126,
        count: normAttr.count,
        type: 'VEC3'
      },
      {
        bufferView: 2,
        componentType: 5126,
        count: colAttr.count,
        type: 'VEC3'
      }
    ]
  };

  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonRem = jsonBuf.length % 4;
  if (jsonRem !== 0) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - jsonRem, 0x20)]);
  }

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  const finalGlb = Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binChunk]);
  fs.writeFileSync(path.join(OUT_DIR, filename), finalGlb);
}

// 1. KOLBASA (Stylized plump sausage baton with clipped ends & label sleeve)
{
  const parts = [];
  const r = 0.044;
  const body = new THREE.CapsuleGeometry(r, 0.21, 6, 12);
  body.rotateZ(Math.PI / 2);
  body.translate(0, r, 0);
  parts.push(colorize(body, '#ffffff'));

  const sleeve = new THREE.CylinderGeometry(r + 0.003, r + 0.003, 0.085, 12);
  sleeve.rotateZ(Math.PI / 2);
  sleeve.translate(0, r, 0);
  parts.push(colorize(sleeve, '#f8f3e8'));

  for (const s of [-1, 1]) {
    const clip = new THREE.CylinderGeometry(0.011, 0.015, 0.022, 8);
    clip.rotateZ(Math.PI / 2);
    clip.translate(s * (0.105 + r + 0.006), r, 0);
    parts.push(colorize(clip, '#d4d4d8'));
  }
  writeGlb('kolbasa.glb', buildMerged(parts));
}

// 2. QAZI (Stylized horseshoe ring with tied twine)
{
  const parts = [];
  const ring = new THREE.TorusGeometry(0.09, 0.035, 10, 20, Math.PI * 1.55);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.036, 0);
  parts.push(colorize(ring, '#ffffff'));

  const band = new THREE.CylinderGeometry(0.039, 0.039, 0.048, 12);
  band.rotateZ(Math.PI / 2);
  band.translate(0, 0.037, -0.09);
  parts.push(colorize(band, '#fef3c7'));

  const knot = new THREE.BoxGeometry(0.045, 0.016, 0.018);
  knot.translate(0.055, 0.036, 0.055);
  parts.push(colorize(knot, '#f5e6c8'));
  writeGlb('qazi.glb', buildMerged(parts));
}

// 3. RULET (Butcher-netted rolled meat cylinder)
{
  const parts = [];
  const r = 0.056;
  const body = new THREE.CylinderGeometry(r, r, 0.21, 14);
  body.rotateZ(Math.PI / 2);
  body.translate(0, r, 0);
  parts.push(colorize(body, '#ffffff'));

  for (const ox of [-0.07, -0.022, 0.022, 0.07]) {
    const twine = new THREE.TorusGeometry(r + 0.0025, 0.004, 6, 14);
    twine.rotateY(Math.PI / 2);
    twine.translate(ox, r, 0);
    parts.push(colorize(twine, '#fef3c7'));
  }
  writeGlb('rulet.glb', buildMerged(parts));
}

// 4. SOSISKA (Linked sausages on sleek rounded tray)
{
  const parts = [];
  const tray = new THREE.BoxGeometry(0.19, 0.018, 0.14);
  tray.translate(0, 0.009, 0);
  parts.push(colorize(tray, '#3f3f46'));

  for (let i = -2; i <= 2; i++) {
    const link = new THREE.CapsuleGeometry(0.014, 0.095, 5, 8);
    link.rotateX(Math.PI / 2);
    link.translate(i * 0.032, 0.03, 0);
    parts.push(colorize(link, '#ffffff'));
  }
  writeGlb('sosiska.glb', buildMerged(parts));
}

// 5. CHEESE WEDGE (Cozy triangular wedge with Swiss dimples)
{
  const parts = [];
  const shape = new THREE.Shape();
  shape.moveTo(-0.078, -0.072);
  shape.lineTo(0.078, -0.072);
  shape.lineTo(0, 0.082);
  shape.closePath();

  const wedge = new THREE.ExtrudeGeometry(shape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2
  });
  wedge.rotateX(-Math.PI / 2);
  wedge.translate(0, 0.006, 0.01);
  parts.push(colorize(wedge, '#ffffff'));

  const badge = new THREE.CylinderGeometry(0.028, 0.028, 0.006, 12);
  badge.translate(0, 0.084, 0.015);
  parts.push(colorize(badge, '#fffbeb'));
  writeGlb('cheese_wedge.glb', buildMerged(parts));
}

// 6. CHEESE WHEEL (Stylized waxed cheese wheel)
{
  const parts = [];
  const wheel = new THREE.CylinderGeometry(0.105, 0.108, 0.078, 18);
  wheel.translate(0, 0.039, 0);
  parts.push(colorize(wheel, '#ffffff'));

  const medallion = new THREE.CylinderGeometry(0.068, 0.068, 0.006, 16);
  medallion.translate(0, 0.08, 0);
  parts.push(colorize(medallion, '#fff7ed'));
  writeGlb('cheese_wheel.glb', buildMerged(parts));
}

// 7. BOTTLE (Cozy lathe-spun bottle)
{
  const parts = [];
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.048, 0.0),
    new THREE.Vector2(0.05, 0.02),
    new THREE.Vector2(0.049, 0.155),
    new THREE.Vector2(0.04, 0.19),
    new THREE.Vector2(0.02, 0.22),
    new THREE.Vector2(0.02, 0.245),
    new THREE.Vector2(0.0, 0.245)
  ];
  const body = new THREE.LatheGeometry(pts, 14);
  parts.push(colorize(body, '#ffffff'));

  const label = new THREE.CylinderGeometry(0.052, 0.052, 0.075, 14);
  label.translate(0, 0.09, 0);
  parts.push(colorize(label, '#f8fafc'));

  const cap = new THREE.CylinderGeometry(0.023, 0.023, 0.022, 12);
  cap.translate(0, 0.252, 0);
  parts.push(colorize(cap, '#e2e8f0'));
  writeGlb('bottle.glb', buildMerged(parts));
}

// 8. CAN (Stylized soda can)
{
  const parts = [];
  const body = new THREE.CylinderGeometry(0.039, 0.039, 0.128, 14);
  body.translate(0, 0.07, 0);
  parts.push(colorize(body, '#ffffff'));

  const band = new THREE.CylinderGeometry(0.0405, 0.0405, 0.042, 14);
  band.translate(0, 0.072, 0);
  parts.push(colorize(band, '#fefce8'));

  const top = new THREE.CylinderGeometry(0.034, 0.039, 0.012, 14);
  top.translate(0, 0.14, 0);
  parts.push(colorize(top, '#e2e8f0'));
  writeGlb('can.glb', buildMerged(parts));
}

// 9. CARTON (Gabled milk/juice TetraPak)
{
  const parts = [];
  const body = new THREE.BoxGeometry(0.088, 0.19, 0.088);
  body.translate(0, 0.095, 0);
  parts.push(colorize(body, '#ffffff'));

  const band = new THREE.BoxGeometry(0.091, 0.07, 0.091);
  band.translate(0, 0.105, 0);
  parts.push(colorize(band, '#f8fafc'));

  const roof = new THREE.ConeGeometry(0.062, 0.052, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 0.216, 0);
  parts.push(colorize(roof, '#f8fafc'));

  const cap = new THREE.CylinderGeometry(0.014, 0.014, 0.018, 10);
  cap.rotateX(0.45);
  cap.translate(0.02, 0.215, 0.02);
  parts.push(colorize(cap, '#e2e8f0'));
  writeGlb('carton.glb', buildMerged(parts));
}

// 10. TUSHONKA (Oka Tushonka glass jar with gold lid)
{
  const parts = [];
  const jar = new THREE.CylinderGeometry(0.05, 0.048, 0.11, 14);
  jar.translate(0, 0.055, 0);
  parts.push(colorize(jar, '#ffffff'));

  const label = new THREE.CylinderGeometry(0.052, 0.052, 0.056, 14);
  label.translate(0, 0.056, 0);
  parts.push(colorize(label, '#fef3c7'));

  const lid = new THREE.CylinderGeometry(0.047, 0.047, 0.018, 14);
  lid.translate(0, 0.118, 0);
  parts.push(colorize(lid, '#eab308'));
  writeGlb('tushonka.glb', buildMerged(parts));
}

// 11. MEAT TRAY (Butcher tray with rounded steak cut)
{
  const parts = [];
  const tray = new THREE.BoxGeometry(0.21, 0.022, 0.15);
  tray.translate(0, 0.011, 0);
  parts.push(colorize(tray, '#27272a'));

  const steak = new THREE.BoxGeometry(0.165, 0.036, 0.11);
  steak.translate(0, 0.038, 0);
  parts.push(colorize(steak, '#ffffff'));

  const fatStripe = new THREE.BoxGeometry(0.168, 0.01, 0.024);
  fatStripe.translate(0, 0.054, -0.015);
  parts.push(colorize(fatStripe, '#ffe4e6'));
  writeGlb('meat_tray.glb', buildMerged(parts));
}

// 12. FISH (Smoked fish fillet on dark board)
{
  const parts = [];
  const board = new THREE.BoxGeometry(0.23, 0.014, 0.1);
  board.translate(0, 0.007, 0);
  parts.push(colorize(board, '#27272a'));

  const fish = new THREE.CapsuleGeometry(0.028, 0.125, 5, 10);
  fish.rotateZ(Math.PI / 2);
  fish.scale(1, 0.55, 1.15);
  fish.translate(0, 0.028, 0);
  parts.push(colorize(fish, '#ffffff'));
  writeGlb('fish.glb', buildMerged(parts));
}

// 13. FROZEN PACK (Cozy rounded frozen package)
{
  const parts = [];
  const pack = new THREE.BoxGeometry(0.19, 0.062, 0.145);
  pack.translate(0, 0.031, 0);
  parts.push(colorize(pack, '#ffffff'));

  const topSticker = new THREE.BoxGeometry(0.13, 0.006, 0.095);
  topSticker.translate(0, 0.064, 0);
  parts.push(colorize(topSticker, '#f0f9ff'));
  writeGlb('frozen_pack.glb', buildMerged(parts));
}

// 14. CUP (Yogurt / Ice cream tub)
{
  const parts = [];
  const cup = new THREE.CylinderGeometry(0.052, 0.038, 0.095, 14);
  cup.translate(0, 0.048, 0);
  parts.push(colorize(cup, '#ffffff'));

  const lid = new THREE.CylinderGeometry(0.057, 0.056, 0.014, 14);
  lid.translate(0, 0.102, 0);
  parts.push(colorize(lid, '#f8fafc'));
  writeGlb('cup.glb', buildMerged(parts));
}

// 15. BOX (Pasta / Coffee box)
{
  const parts = [];
  const box = new THREE.BoxGeometry(0.155, 0.21, 0.068);
  box.translate(0, 0.105, 0);
  parts.push(colorize(box, '#ffffff'));

  const panel = new THREE.BoxGeometry(0.12, 0.09, 0.072);
  panel.translate(0, 0.12, 0);
  parts.push(colorize(panel, '#fffbeb'));
  writeGlb('box.glb', buildMerged(parts));
}

// 16. POUCH (Ketchup / Sauce doy-pack)
{
  const parts = [];
  const pouch = new THREE.CylinderGeometry(0.032, 0.062, 0.18, 10);
  pouch.scale(1.15, 1, 0.55);
  pouch.translate(0, 0.09, 0);
  parts.push(colorize(pouch, '#ffffff'));

  const spout = new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10);
  spout.translate(0, 0.19, 0);
  parts.push(colorize(spout, '#f8fafc'));
  writeGlb('pouch.glb', buildMerged(parts));
}

// 17. BAR (Mozzarella / Eskimo / Butter slab)
{
  const parts = [];
  const bar = new THREE.BoxGeometry(0.16, 0.044, 0.086);
  bar.translate(0, 0.022, 0);
  parts.push(colorize(bar, '#ffffff'));

  const wrap = new THREE.BoxGeometry(0.09, 0.047, 0.09);
  wrap.translate(0, 0.022, 0);
  parts.push(colorize(wrap, '#f8fafc'));
  writeGlb('bar.glb', buildMerged(parts));
}

// 18. JAR (Qaymoq jar)
{
  const parts = [];
  const jar = new THREE.CylinderGeometry(0.052, 0.048, 0.125, 14);
  jar.translate(0, 0.062, 0);
  parts.push(colorize(jar, '#ffffff'));

  const lid = new THREE.CylinderGeometry(0.05, 0.05, 0.022, 14);
  lid.translate(0, 0.135, 0);
  parts.push(colorize(lid, '#22c55e'));
  writeGlb('jar.glb', buildMerged(parts));
}

// 19. PATIR (Uzbek round patir bread)
{
  const parts = [];
  const base = new THREE.CylinderGeometry(0.115, 0.108, 0.038, 18);
  base.translate(0, 0.019, 0);
  parts.push(colorize(base, '#ffffff'));

  const rim = new THREE.TorusGeometry(0.092, 0.022, 8, 18);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, 0.032, 0);
  parts.push(colorize(rim, '#ffffff'));

  const center = new THREE.CylinderGeometry(0.058, 0.058, 0.008, 14);
  center.translate(0, 0.039, 0);
  parts.push(colorize(center, '#fde68a'));
  writeGlb('patir.glb', buildMerged(parts));
}

console.log(`Generated 19 stylized low-poly GLB models in ${OUT_DIR}`);
