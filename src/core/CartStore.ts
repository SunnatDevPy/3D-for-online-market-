import { CartItemDTO, ProductDTO } from '../integrations/posContract';
import { EventBus } from './EventBus';

export class CartStore {
  private items = new Map<string, CartItemDTO>();

  constructor(private readonly bus: EventBus) {}

  addProduct(product: ProductDTO): boolean {
    const existing = this.items.get(product.id);
    if (existing) {
      if (existing.quantity + 1 > product.stock) {
        this.bus.emit('toast:show', {
          message: `"${product.name}" omborda qolmadi`,
          accent: 'warn'
        });
        return false;
      }
      existing.quantity += 1;
      existing.lineTotal = existing.quantity * existing.unitPrice;
    } else {
      if (product.stock < 1) {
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
        quantity: 1,
        lineTotal: product.price,
        unit: product.unit,
        visual: product.visual
      });
    }

    this.bus.emit('cart:item-added', { product });
    this.emitUpdated();
    return true;
  }

  decrementProduct(productId: string): void {
    const existing = this.items.get(productId);
    if (!existing) return;
    existing.quantity -= 1;
    if (existing.quantity <= 0) {
      this.items.delete(productId);
    } else {
      existing.lineTotal = existing.quantity * existing.unitPrice;
    }
    this.bus.emit('cart:item-removed', { productId });
    this.emitUpdated();
  }

  removeProduct(productId: string): void {
    const existing = this.items.get(productId);
    if (!existing) return;
    const count = existing.quantity;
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

  getTotalCount(): number {
    let total = 0;
    for (const item of this.items.values()) total += item.quantity;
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
