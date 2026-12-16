import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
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
  const fit = (text: string, weight: number, size: number, width: number) => {
    do c.font = `${weight} ${size--}px ${FONT}`;
    while (c.measureText(text).width > width && size > 14);
  };
  c.fillStyle = '#ffffff';
  c.fillRect(x, y, CELL_W, CELL_H);
  c.fillStyle = '#b3131b';
  c.fillRect(x, y, 16, CELL_H);

  c.fillStyle = '#16181c';
  fit(p.name, 700, 44, CELL_W - 56);
  c.fillText(p.name, x + 34, y + 50);

  const price = formatUzs(p.price).replace(" so'm", '');
  c.fillStyle = '#b3131b';
  fit(price, 800, 132, CELL_W - 190);
  c.fillText(price, x + 30, y + 168);
  const unitX = x + 46 + c.measureText(price).width;
  c.fillStyle = '#16181c';
  c.font = `700 42px ${FONT}`;
  c.fillText("so'm", unitX, y + 116);
  c.fillText(`1 ${p.unit}`, unitX, y + 164);
  c.fillStyle = '#5b616b';
  c.font = `600 20px ${FONT}`;
  if (p.plu) c.fillText(`PLU ${p.plu}`, x + 34, y + 194);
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
