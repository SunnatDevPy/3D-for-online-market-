import type { ProductDTO } from '../integrations/posContract';

export interface CatalogPhotoEntry {
  image?: string;
  note?: string;
}

export type CatalogPhotoMap = Record<string, CatalogPhotoEntry>;

let currentMap: CatalogPhotoMap = {};

/** Fetches real uploaded product photos & notes from /api/catalog-photos (gracefully empty offline). */
export async function loadCatalogPhotos(): Promise<CatalogPhotoMap> {
  try {
    const res = await fetch('./api/catalog-photos', { cache: 'no-store' });
    if (!res.ok) return {};
    const data = (await res.json()) as unknown;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      currentMap = data as CatalogPhotoMap;
      return currentMap;
    }
  } catch {
    // static / offline mode
  }
  return {};
}

export function getCatalogPhoto(productId: string): CatalogPhotoEntry | undefined {
  return currentMap[productId];
}

/** Enriches catalog products with real uploaded photos so every card/search/cart renders them automatically. */
export function applyCatalogPhotos(products: ProductDTO[], map: CatalogPhotoMap): ProductDTO[] {
  currentMap = map;
  return products.map((p) => {
    const entry = map[p.id];
    if (!entry?.image) return p;
    return {
      ...p,
      visual: {
        ...p.visual,
        imageUrl: entry.image
      }
    };
  });
}

/** Helpful default store badge/meta line for every category when admin hasn't added a custom note yet. */
export function defaultProductNote(product: ProductDTO): string {
  const custom = currentMap[product.id]?.note;
  if (custom) return custom;
  switch (product.category) {
    case 'kolbasa':
      return "Halol • Yangi keltirilgan • Sovuq vitrinada saqlanadi";
    case 'sirlar':
      return "Tabiiy sutdan • Sovuq vitrinada • Vaznlab beriladi";
    case 'gosht':
      return "100% Halol • Yangi so'yilgan • Sifat kafolati";
    case 'xolodilnik':
      return "Sovutilgan • Yangi partiya";
    case 'morozilnik':
      return "−18 °C da saqlanadi • Tez tayyorlanadi";
    case 'non':
      return "Yangi pishirilgan • Issiq nonvoyxonadan";
    default:
      return "OKA GO'SHT sifatli mahsuloti";
  }
}
