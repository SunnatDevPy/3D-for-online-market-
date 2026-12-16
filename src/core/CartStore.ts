import { CartItemDTO, ProductDTO, stepOf } from '../integrations/posContract';
import { EventBus } from './EventBus';

export class CartStore {
  private items = new Map<string, CartItemDTO>();

  constructor(private readonly bus: EventBus) {}

  addProduct(product: ProductDTO): boolean {
    return this.addProductQty(product, stepOf(product.unit));
  }

  /** Add a specific weight (e.g. 0.25 / 0.5 / 1 / 1.5 kg) or piece count in one tap */
  addProductQty(product: ProductDTO, rawQty: number): boolean {
    const qty = Math.round(rawQty * 100) / 100;
    if (!(qty > 0)) return false;
    const existing = this.items.get(product.id);
    if (existing) {
      const next = Math.round((existing.quantity + qty) * 100) / 100;
      if (next > product.stock) {
        this.bus.emit('toast:show', {
          message: `"${product.name}" omborda qolmadi`,
          accent: 'warn'
        });
        return false;
      }
      existing.quantity = next;
      existing.lineTotal = Math.round(existing.quantity * existing.unitPrice);
    } else {
      if (product.stock < qty) {
        this.bus.emit('toast:show', {
          message: `"${product.name}" omborda qolmadi`,
          accent: 'warn'
        });
        return false;
      }
      this.items.set(product.id, {
        productId: product.id,
        sku: product.sku,
        plu: product.plu,
        barcode: product.barcode,
        name: product.name,
        unitPrice: product.price,
        quantity: qty,
        lineTotal: Math.round(qty * product.price),
        unit: product.unit,
        visual: product.visual
      });
    }

    this.bus.emit('cart:item-added', { product });
    this.emitUpdated();
    return true;
  }

  /** Set exact quantity/weight directly (e.g. from quick weight chips in Cart) */
  setProductQty(productId: string, rawQty: number, maxStock?: number): void {
    const existing = this.items.get(productId);
    if (!existing) return;
    const qty = Math.round(rawQty * 100) / 100;
    if (qty <= 0) {
      this.items.delete(productId);
      this.bus.emit('cart:item-removed', { productId });
      this.emitUpdated();
      return;
    }
    if (maxStock !== undefined && qty > maxStock) {
      this.bus.emit('toast:show', {
        message: `"${existing.name}" omborda qolmadi`,
        accent: 'warn'
      });
      return;
    }
    existing.quantity = qty;
    existing.lineTotal = Math.round(existing.quantity * existing.unitPrice);
    this.emitUpdated();
  }

  decrementProduct(productId: string): void {
    const existing = this.items.get(productId);
    if (!existing) return;
    const next = Math.round((existing.quantity - stepOf(existing.unit)) * 100) / 100;
    if (next <= 0) {
      this.items.delete(productId);
    } else {
      existing.quantity = next;
      existing.lineTotal = Math.round(existing.quantity * existing.unitPrice);
    }
    this.bus.emit('cart:item-removed', { productId });
    this.emitUpdated();
  }

  removeProduct(productId: string): void {
    const existing = this.items.get(productId);
    if (!existing) return;
    const count = existing.quantity / stepOf(existing.unit);
    this.items.delete(productId);
    for (let i = 0; i < count; i++) {
      this.bus.emit('cart:item-removed', { productId });
    }
    this.emitUpdated();
  }

  clear(): void {
    const ids = Array.from(this.items.keys());
    this.items.clear();
    for (const id of ids) {
      this.bus.emit('cart:item-removed', { productId: id });
    }
    this.emitUpdated();
  }

  getItems(): CartItemDTO[] {
    return Array.from(this.items.values()).map((item) => ({ ...item }));
  }

  /** Pieces taken from the shelves: every half kilo is one */
  getTotalCount(): number {
    let total = 0;
    for (const item of this.items.values()) total += item.quantity / stepOf(item.unit);
    return total;
  }

  getTotalAmount(): number {
    let total = 0;
    for (const item of this.items.values()) total += item.lineTotal;
    return total;
  }

  private emitUpdated(): void {
    this.bus.emit('cart:updated', {
      items: this.getItems(),
      totalCount: this.getTotalCount(),
      totalAmount: this.getTotalAmount()
    });
  }
}
