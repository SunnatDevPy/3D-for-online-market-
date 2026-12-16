import {
  CartItemDTO,
  PosOrderPayload,
  PosOrderReceipt,
  PosProvider,
  ProductDTO,
  StockValidationResult
} from './posContract';

export interface AynexPosConfig {
  baseUrl: string;
  apiKey: string;
  storeId: string;
  terminalId: string;
}

/**
 * Future Aynex POS REST API Adapter.
 * Swap MockPosProvider with new AynexPosProvider(config) in src/main.ts
 * once your Aynex POS API endpoints and credentials are ready.
 */
export class AynexPosProvider implements PosProvider {
  readonly providerName = 'Aynex POS Live API';
  readonly isLivePos = true;

  constructor(private readonly config: AynexPosConfig) {}

  private headers(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.config.apiKey}`,
      'X-Aynex-Store-Id': this.config.storeId,
      'X-Aynex-Terminal-Id': this.config.terminalId
    };
  }

  async getCatalog(): Promise<ProductDTO[]> {
    const res = await fetch(`${this.config.baseUrl}/v1/stores/${this.config.storeId}/catalog`, {
      headers: this.headers()
    });
    if (!res.ok) throw new Error(`Aynex POS catalog error: ${res.status}`);
    return (await res.json()) as ProductDTO[];
  }

  async validateStock(items: CartItemDTO[]): Promise<StockValidationResult> {
    const res = await fetch(`${this.config.baseUrl}/v1/inventory/validate`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        storeId: this.config.storeId,
        items: items.map((i) => ({ sku: i.sku, quantity: i.quantity }))
      })
    });
    if (!res.ok) throw new Error(`Aynex POS stock validation error: ${res.status}`);
    return (await res.json()) as StockValidationResult;
  }

  async createCheckoutOrder(payload: PosOrderPayload): Promise<PosOrderReceipt> {
    const res = await fetch(`${this.config.baseUrl}/v1/pos/orders`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        ...payload,
        provider: 'aynex_pos',
        storeId: this.config.storeId,
        posTerminalId: this.config.terminalId
      })
    });
    if (!res.ok) throw new Error(`Aynex POS checkout error: ${res.status}`);
    return (await res.json()) as PosOrderReceipt;
  }
}
