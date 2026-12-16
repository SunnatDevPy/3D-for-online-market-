import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { getProductPromo } from '../core/promos';
import { formatUzs, type ProductDTO } from '../integrations/posContract';
import type { PriceTagPlacement } from '../r3f/StoreLayoutData';

const TAG_W = 0.2;
const TAG_H = 0.068;
const CELL_W = 600;
const CELL_H = 204;
const COLS = 6; // a page stays below 4096 px, the limit of many phones
const PER_PAGE = COLS * 20;
/** Phones get smaller pictures: their memory is short and the tag is smaller on their screen anyway */
const SHARPNESS = window.matchMedia('(pointer: coarse)').matches ? 0.6 : 1;
const FONT = '"Plus Jakarta Sans", Arial, sans-serif';

/** Card with rounded corners, from -1 to 1, counter-clockwise */
const OUTLINE = [0, 1, 2, 3].flatMap((corner) =>
  [0, 1, 2, 3].map((step): [number, number] => {
    const r = 0.0075;
    const a = ((corner + step / 3) * Math.PI) / 2;
    const sx = corner === 0 || corner === 3 ? 1 : -1;
    const sy = corner < 2 ? 1 : -1;
    return [sx - ((sx - Math.cos(a)) * r * 2) / TAG_W, sy - ((sy - Math.sin(a)) * r * 2) / TAG_H];
  })
);

/** Name on top, the price as large as it fits, next to it what it is for. */
function drawTag(c: CanvasRenderingContext2D, p: ProductDTO, x: number, y: number): void {
  const promo = getProductPromo(p);
  const fit = (text: string, weight: number, size: number, width: number) => {
    do c.font = `${weight} ${size--}px ${FONT}`;
    while (c.measureText(text).width > width && size > 14);
  };
  c.fillStyle = promo ? '#fffbeb' : '#ffffff';
  c.fillRect(x, y, CELL_W, CELL_H);
  c.fillStyle = promo ? '#eab308' : '#b3131b';
  c.fillRect(x, y, 18, CELL_H);

  if (promo) {
    // Crisp red AKSIYA discount ribbon on top-right
    c.fillStyle = '#dc2626';
    c.beginPath();
    c.roundRect(x + CELL_W - 184, y + 8, 174, 42, 10);
    c.fill();
    c.fillStyle = '#fef08a';
    c.font = `800 24px ${FONT}`;
    c.fillText(`AKSIYA ${promo.badge}`, x + CELL_W - 170, y + 37);
  }

  c.fillStyle = '#16181c';
  fit(p.name, 700, 42, promo ? CELL_W - 224 : CELL_W - 56);
  c.fillText(p.name, x + 34, y + 48);

  const price = formatUzs(p.price).replace(" so'm", '');
  c.fillStyle = promo ? '#dc2626' : '#b3131b';
  fit(price, 800, 128, CELL_W - 196);
  c.fillText(price, x + 30, y + 166);
  const unitX = x + 46 + c.measureText(price).width;
  c.fillStyle = '#16181c';
  c.font = `700 40px ${FONT}`;
  c.fillText("so'm", unitX, y + 114);
  c.fillText(`1 ${p.unit}`, unitX, y + 160);

  if (promo) {
    const oldText = formatUzs(promo.originalPrice).replace(" so'm", '');
    c.fillStyle = '#64748b';
    c.font = `700 24px ${FONT}`;
    c.fillText(oldText, x + 34, y + 194);
    const ow = c.measureText(oldText).width;
    c.strokeStyle = '#dc2626';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + 32, y + 186);
    c.lineTo(x + 38 + ow, y + 186);
    c.stroke();
  } else {
    c.fillStyle = '#5b616b';
    c.font = `600 20px ${FONT}`;
    if (p.plu) c.fillText(`PLU ${p.plu}`, x + 34, y + 194);
  }
}

function buildPage(list: ProductDTO[], tags: PriceTagPlacement[]) {
  const canvas = document.createElement('canvas');
  const [width, height] = [COLS * CELL_W, Math.ceil(list.length / COLS) * CELL_H];
  canvas.width = width * SHARPNESS;
  canvas.height = height * SHARPNESS;
  const c = canvas.getContext('2d')!;
  c.scale(canvas.width / width, canvas.height / height);
  const cell = new Map<string, [number, number]>();
  list.forEach((p, i) => {
    const at: [number, number] = [(i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H];
    cell.set(p.id, at);
    drawTag(c, p, ...at);
  });

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const t of tags) {
    const at = cell.get(t.product.id);
    if (!at) continue;
    // text runs to the reader's right
    const rx = Math.cos(t.rotationY);
    const rz = -Math.sin(t.rotationY);
    const [x, y, z] = t.position;
    const k = pos.length / 3;
    for (const [sx, sy] of OUTLINE) {
      pos.push(x + (sx * rx * TAG_W) / 2, y + (sy * TAG_H) / 2, z + (sx * rz * TAG_W) / 2);
      const m = 3; // keep clear of the neighbouring tag
      uv.push((at[0] + CELL_W / 2 + sx * (CELL_W / 2 - m)) / width, 1 - (at[1] + CELL_H / 2 - sy * (CELL_H / 2 - m)) / height);
    }
    for (let i = 1; i < OUTLINE.length - 1; i++) idx.push(k, k + i, k + i + 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  return { texture, geometry };
}

/** White price tags. Each product is drawn once; a page of tags is one texture and one draw call. */
export const ShelfTags: React.FC<{ tags: PriceTagPlacement[] }> = ({ tags }) => {
  // the canvas can only use the shop's font after it has been downloaded
  const [font, setFont] = useState('waiting');
  useEffect(() => {
    let live = true;
    const done = () => live && setFont('ready');
    Promise.all([700, 800].map((w) => document.fonts.load(`${w} 60px "Plus Jakarta Sans"`))).then(done, done);
    return () => {
      live = false;
    };
  }, []);

  const pages = useMemo(() => {
    if (font === 'waiting') return [];
    const products = [...new Map(tags.map((t) => [t.product.id, t.product])).values()];
    return Array.from({ length: Math.ceil(products.length / PER_PAGE) }, (_, i) =>
      buildPage(products.slice(i * PER_PAGE, (i + 1) * PER_PAGE), tags)
    );
  }, [tags, font]);

  useEffect(
    () => () => {
      for (const p of pages) {
        p.texture.dispose();
        p.geometry.dispose();
      }
    },
    [pages]
  );

  return (
    <group name="ShelfTags">
      {pages.map((p, i) => (
        <mesh key={i} geometry={p.geometry}>
          <meshBasicMaterial map={p.texture} color="#e6e6e6" />
        </mesh>
      ))}
    </group>
  );
};
