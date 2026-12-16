import { CartItemDTO, PosOrderReceipt, ProductDTO } from '../integrations/posContract';

export type GameMode = 'title' | 'arrive' | 'shopping' | 'cart' | 'checkout' | 'receipt';

export interface DoorHoverInfo {
  label: string;
  kind: 'fridge_door' | 'freezer_lid';
  isOpen: boolean;
}

export interface GameEvents {
  'mode:changed': { mode: GameMode; previous: GameMode };
  'cart:updated': { items: CartItemDTO[]; totalCount: number; totalAmount: number };
  'cart:item-added': { product: ProductDTO };
  'cart:item-removed': { productId: string };
  'hover:changed': { product: ProductDTO | null; door: DoorHoverInfo | null; distance: number };
  'checkout:zone': { inside: boolean };
  'checkout:completed': { receipt: PosOrderReceipt };
  'toast:show': { message: string; accent?: 'info' | 'success' | 'warn' };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEvents, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<unknown>);
    return () => {
      set?.delete(handler as Handler<unknown>);
    };
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }
}
