import { beforeEach, describe, expect, it } from 'vitest';
import { CartStore } from '../../src/core/CartStore';
import { EventBus } from '../../src/core/EventBus';
import { MockPosProvider } from '../../src/integrations/mockPosProvider';
import type { ProductDTO } from '../../src/integrations/posContract';

const catalog = await new MockPosProvider().getCatalog();
const product = (over: Partial<ProductDTO>): ProductDTO => ({ ...catalog[0], unit: 'dona', ...over });

describe('CartStore', () => {
  let cart: CartStore;
  let toasts: string[];
  beforeEach(() => {
    const bus = new EventBus();
    toasts = [];
    bus.on('toast:show', (t) => toasts.push(t.message));
    cart = new CartStore(bus);
  });

  it('adds up quantity and price', () => {
    const p = product({ id: 'a', price: 140000, stock: 5 });
    cart.addProduct(p);
    cart.addProduct(p);
    expect(cart.getTotalCount()).toBe(2);
    expect(cart.getTotalAmount()).toBe(280000);
  });

  it('never goes above the stock, also when the stock is not a whole number', () => {
    const p = product({ id: 'b', stock: 2.4 });
    expect([1, 2, 3].map(() => cart.addProduct(p))).toEqual([true, true, false]);
    expect(cart.getTotalCount()).toBe(2);
    expect(toasts).toHaveLength(1);
  });

  it('sells what is weighed by the half kilo', () => {
    const p = product({ id: 'k', unit: 'kg', price: 90000, stock: 1.2 });
    expect([1, 2, 3].map(() => cart.addProduct(p))).toEqual([true, true, false]);
    expect(cart.getItems()[0]).toMatchObject({ quantity: 1, lineTotal: 90000 });
    expect(cart.getTotalCount()).toBe(2);
    cart.decrementProduct('k');
    expect(cart.getItems()[0]).toMatchObject({ quantity: 0.5, lineTotal: 45000 });
  });

  it('refuses a product that is out of stock', () => {
    expect(cart.addProduct(product({ id: 'c', stock: 0.5 }))).toBe(false);
    expect(cart.getItems()).toEqual([]);
  });

  it('removes a line when its quantity reaches zero', () => {
    const p = product({ id: 'd', stock: 5 });
    cart.addProduct(p);
    cart.decrementProduct('d');
    expect(cart.getItems()).toEqual([]);
    expect(cart.getTotalAmount()).toBe(0);
  });
});
