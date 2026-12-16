export type ProductCategory =
  | 'kolbasa'
  | 'sirlar'
  | 'xolodilnik'
  | 'morozilnik'
  | 'polka'
  | 'non'
  | 'gosht';

export type ProductShape =
  | 'kolbasa'
  | 'qazi'
  | 'sosiska'
  | 'rulet'
  | 'cheese_wedge'
  | 'cheese_wheel'
  | 'meat_tray'
  | 'fish'
  | 'tushonka'
  | 'frozen_pack'
  | 'patir'
  | 'bottle'
  | 'can'
  | 'carton'
  | 'box'
  | 'cup'
  | 'pouch'
  | 'bar'
  | 'jar';

export type PaymentMethod = 'cash' | 'card' | 'qr';

export interface ProductVisualPreset {
  shape: ProductShape;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  labelTitle: string;
  labelSubtitle: string;
  /** Optional real product photo URL (applied automatically onto label/front texture when provided) */
  imageUrl?: string;
  scale?: number;
  /** Name of the realistic model in public/assets/products.glb. Without it the old simple shape is used. */
  model?: string;
}

export interface ProductDTO {
  id: string;
  sku: string;
  plu: string;
  barcode: string;
  name: string;
  category: ProductCategory;
  categoryLabel: string;
  price: number;
  currency: 'UZS';
  unit: 'kg' | 'dona';
  stock: number;
  shelfZone: ProductCategory;
  visual: ProductVisualPreset;
}

export interface CartItemDTO {
  productId: string;
  sku: string;
  plu: string;
  barcode: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  unit: 'kg' | 'dona';
  visual: ProductVisualPreset;
}

export interface PosOrderPayload {
  provider: 'mock' | 'aynex_pos';
  storeId: string;
  posTerminalId: string;
  externalSessionId: string;
  currency: 'UZS';
  paymentMethod: PaymentMethod;
  items: Array<{
    productId: string;
    sku: string;
    plu: string;
    barcode: string;
    name: string;
    quantity: number;
    unit: 'kg' | 'dona';
    unitPrice: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
  createdAt: string;
}

export interface PosOrderReceipt {
  receiptNumber: string;
  fiscalSign: string;
  status: 'PAID' | 'PENDING';
  storeName: string;
  terminalName: string;
  payload: PosOrderPayload;
  paidAt: string;
}

export interface StockValidationResult {
  valid: boolean;
  outOfStockSkus: string[];
}

/**
 * Unified POS integration contract.
 * Replace MockPosProvider with AynexPosProvider once backend endpoints are live.
 */
export interface PosProvider {
  readonly providerName: string;
  readonly isLivePos: boolean;
  getCatalog(): Promise<ProductDTO[]>;
  validateStock(items: CartItemDTO[]): Promise<StockValidationResult>;
  createCheckoutOrder(payload: PosOrderPayload): Promise<PosOrderReceipt>;
}

/** What one press adds: half a kilo of what is weighed, one piece of the rest */
export const stepOf = (unit: 'kg' | 'dona'): number => (unit === 'kg' ? 0.5 : 1);

/** "1,5 kg", "2 dona" */
export const formatQty = (quantity: number, unit: 'kg' | 'dona'): string => `${String(quantity).replace('.', ',')} ${unit}`;

export function formatUzs(amount: number): string {
  return `${Math.round(amount).toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`;
}
