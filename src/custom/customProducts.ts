import * as THREE from 'three';
import type { ProductCategory, ProductDTO } from '../integrations/posContract';
import { buildShape, type CustomShape, type Outline } from './shapes';

/** A product made from a picture in admin.html, as the server keeps it */
export interface CustomRecord {
  id: string;
  name: string;
  price: number;
  unit: 'kg' | 'dona';
  category: ProductCategory;
  shape: CustomShape;
  /** centimetres */
  height: number;
  depth: number;
}

export interface CustomProduct {
  product: ProductDTO;
  /** Key of the geometry and the texture */
  model: string;
  geometry: THREE.BufferGeometry;
  texture: THREE.Texture;
}

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  kolbasa: 'Kolbasa va Qazi',
  sirlar: 'Sirlar',
  xolodilnik: 'Sut mahsulotlari',
  morozilnik: 'Muzlatilgan mahsulotlar',
  polka: 'Quruq mahsulotlar',
  non: 'Non va pishiriqlar',
  gosht: "Go'sht"
};

/**
 * One picture holds both: the product on top and its outline under it, white on black.
 * (An alpha channel would lose the colours outside the outline.)
 */
export function packPicture(picture: HTMLCanvasElement, mask: Uint8Array): string {
  const k = Math.min(1, 512 / Math.max(picture.width, picture.height));
  const w = Math.max(8, Math.round(picture.width * k));
  const h = Math.max(8, Math.round(picture.height * k));
  const shape = document.createElement('canvas');
  shape.width = picture.width;
  shape.height = picture.height;
  const s = shape.getContext('2d')!;
  const img = s.createImageData(picture.width, picture.height);
  mask.forEach((m, i) => img.data.set([m * 255, m * 255, m * 255, 255], i * 4));
  s.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h * 2;
  const c = out.getContext('2d')!;
  c.drawImage(picture, 0, 0, w, h);
  c.drawImage(shape, 0, h, w, h);
  const url = out.toDataURL('image/webp', 0.9);
  if (!url.startsWith('data:image/webp')) throw new Error("Bu brauzer rasmni saqlay olmaydi. Chrome yoki Edge'da oching");
  return url;
}

export function unpackPicture(img: HTMLImageElement): { picture: HTMLCanvasElement; outline: Outline } {
  const width = img.naturalWidth;
  const height = img.naturalHeight / 2;
  const picture = document.createElement('canvas');
  picture.width = width;
  picture.height = height;
  const c = picture.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, -height);
  const data = c.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] > 127 ? 1 : 0;
  c.drawImage(img, 0, 0);
  return { picture, outline: { width, height, mask } };
}

export function pictureTexture(picture: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(picture);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

async function load(r: CustomRecord): Promise<CustomProduct> {
  const img = new Image();
  img.src = `./api/products/${r.id}.webp`;
  await img.decode();
  const { picture, outline } = unpackPicture(img);
  const model = `c_${r.id}`;
  return {
    model,
    geometry: buildShape(r.shape, outline, r.height / 100, r.depth / 100),
    texture: pictureTexture(picture),
    product: {
      id: `custom-${r.id}`,
      sku: r.id,
      plu: '', // given by the till, so nothing is invented here
      barcode: '',
      name: r.name,
      category: r.category,
      categoryLabel: CATEGORY_LABELS[r.category],
      price: r.price,
      currency: 'UZS',
      unit: r.unit,
      stock: 100,
      shelfZone: r.category,
      visual: {
        model,
        shape: 'box',
        primaryColor: '#b8292f',
        secondaryColor: '#ffffff',
        accentColor: '#fef3c7',
        labelTitle: r.name.toUpperCase(),
        labelSubtitle: ''
      }
    }
  };
}

/** The shop also runs from plain files, without a server: then there are simply no extra products. */
export async function loadCustomProducts(): Promise<CustomProduct[]> {
  try {
    const res = await fetch('./api/products');
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return [];
    const list = (await res.json()) as CustomRecord[];
    const done = await Promise.allSettled(list.map(load));
    return done.flatMap((d) => (d.status === 'fulfilled' ? [d.value] : []));
  } catch {
    return [];
  }
}
