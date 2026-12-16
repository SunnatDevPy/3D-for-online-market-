import type { ProductDTO } from '../integrations/posContract';

export interface ProductPromo {
  discountPct: number;
  originalPrice: number;
  badge: string;
}

const DISCOUNT_TIERS = [10, 15, 15, 20, 10, 15, 20, 12];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Picks ~14% of the catalog deterministically as daily "AKSIYA" deals
 * (keeping price clean in 1000 UZS steps and guaranteed consistent across 3D tags, HUD & search).
 */
export function getProductPromo(product: ProductDTO): ProductPromo | null {
  if (product.price < 8000) return null;
  const h = hashId(product.id || product.sku || product.name);
  if (h % 7 !== 0) return null;
  const discountPct = DISCOUNT_TIERS[(h >>> 3) % DISCOUNT_TIERS.length];
  const rawOriginal = product.price / (1 - discountPct / 100);
  const originalPrice = Math.ceil(rawOriginal / 1000) * 1000;
  if (originalPrice <= product.price) return null;
  return {
    discountPct,
    originalPrice,
    badge: `-${discountPct}%`
  };
}
