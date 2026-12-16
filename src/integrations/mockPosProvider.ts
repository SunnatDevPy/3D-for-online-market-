import { DEPARTMENT_PRODUCTS } from './departments';
import {
  CartItemDTO,
  PosOrderPayload,
  PosOrderReceipt,
  PosProvider,
  ProductDTO,
  StockValidationResult
} from './posContract';

/**
 * Real OKA GO'SHT inventory catalog imported directly from the store's Excel export
 * with authentic product names, PLU codes, units (kg/dona), and UZS prices.
 */
const OKA_GOSHT_CATALOG: ProductDTO[] = [
  // =========================================================================
  // 1. KOLBASA, QAZI VA RULETLAR (Deli Vitrina + Piramida taxlama)
  // =========================================================================
  {
    id: 'oka-10017',
    sku: '10017',
    plu: '14',
    barcode: '100170014',
    name: 'Mol press',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 305000,
    currency: 'UZS',
    unit: 'kg',
    stock: 23.91,
    shelfZone: 'kolbasa',
    visual: {
      model: 'ham_press',
      shape: 'rulet',
      primaryColor: '#cdc4ba',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'MOL PRESS',
      labelSubtitle: ''
    }
  },
  {
    id: 'oka-12667',
    sku: '12667',
    plu: '69',
    barcode: '126670069',
    name: 'Kolbasa mol+tovuq "dudlangan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 140000,
    currency: 'UZS',
    unit: 'kg',
    stock: 6.9,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_moltovuq',
      shape: 'kolbasa',
      primaryColor: '#ba5824',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'MOL+TOVUQ',
      labelSubtitle: 'DUDLANGAN'
    }
  },
  {
    id: 'oka-11456',
    sku: '11456',
    plu: '75',
    barcode: '114560075',
    name: 'Kolbasa qaynatma "sutli"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 75000,
    currency: 'UZS',
    unit: 'kg',
    stock: 11.47,
    shelfZone: 'kolbasa',
    visual: {
      model: 'loaf_sutli',
      shape: 'kolbasa',
      primaryColor: '#ded0c2',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'SUTLI',
      labelSubtitle: 'QAYNATMA'
    }
  },
  {
    id: 'oka-10040',
    sku: '10040',
    plu: '36',
    barcode: '100400036',
    name: 'Kolbasa qaynatma',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 120000,
    currency: 'UZS',
    unit: 'kg',
    stock: 6.73,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_oddiy',
      shape: 'kolbasa',
      primaryColor: '#d4cebc',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'QAYNATMA',
      labelSubtitle: ''
    }
  },
  {
    id: 'oka-10446',
    sku: '10446',
    plu: '45',
    barcode: '104460045',
    name: 'Kurka "sharik"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 130000,
    currency: 'UZS',
    unit: 'kg',
    stock: 14.55,
    shelfZone: 'kolbasa',
    visual: {
      model: 'ball_kurka',
      shape: 'rulet',
      primaryColor: '#804e28',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'KURKA',
      labelSubtitle: 'SHARIK'
    }
  },
  {
    id: 'oka-10035',
    sku: '10035',
    plu: '32',
    barcode: '100350032',
    name: 'Kurka file "dudlangan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 180000,
    currency: 'UZS',
    unit: 'kg',
    stock: 10,
    shelfZone: 'kolbasa',
    visual: {
      model: 'loaf_kurka',
      shape: 'rulet',
      primaryColor: '#c6884a',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'KURKA FILE',
      labelSubtitle: 'DUDLANGAN'
    }
  },
  {
    id: 'oka-12823',
    sku: '12823',
    plu: '12823',
    barcode: '128230000',
    name: 'Sardelka mol',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 140000,
    currency: 'UZS',
    unit: 'kg',
    stock: 12.47,
    shelfZone: 'kolbasa',
    visual: {
      model: 'links_sardelka',
      shape: 'sosiska',
      primaryColor: '#962820',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'SARDELKA',
      labelSubtitle: 'MOL'
    }
  },
  {
    id: 'oka-12646',
    sku: '12646',
    plu: '111',
    barcode: '126460111',
    name: 'Ot + mol rulet',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 250000,
    currency: 'UZS',
    unit: 'kg',
    stock: 8.26,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_otmol',
      shape: 'rulet',
      primaryColor: '#a61230',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'OT + MOL',
      labelSubtitle: 'RULET'
    }
  },
  {
    id: 'oka-10030',
    sku: '10030',
    plu: '27',
    barcode: '100300027',
    name: 'Tovuq semiz "dudlangan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 97000,
    currency: 'UZS',
    unit: 'kg',
    stock: 17.15,
    shelfZone: 'kolbasa',
    visual: {
      model: 'vac_tovuq',
      shape: 'qazi',
      primaryColor: '#b2703a',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'TOVUQ',
      labelSubtitle: 'DUDLANGAN'
    }
  },
  {
    id: 'oka-10052',
    sku: '10052',
    plu: '10052',
    barcode: '100520000',
    name: 'Tushonka mol til 400ml',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 75000,
    currency: 'UZS',
    unit: 'dona',
    stock: 13,
    shelfZone: 'kolbasa',
    visual: {
      model: 'jar_til',
      shape: 'tushonka',
      primaryColor: '#704e3a',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'TUSHONKA',
      labelSubtitle: 'MOL TILI'
    }
  },
  {
    id: 'oka-10717',
    sku: '10717',
    plu: '10717',
    barcode: '107170000',
    name: 'Holodes mol go\'shtli',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 25000,
    currency: 'UZS',
    unit: 'dona',
    stock: 486,
    shelfZone: 'kolbasa',
    visual: {
      model: 'cup_holodes',
      shape: 'cup',
      primaryColor: '#ded4b6',
      secondaryColor: '#3f2a20',
      accentColor: '#fef3c7',
      labelTitle: 'HOLODES',
      labelSubtitle: 'MOL GO\'SHTLI'
    }
  },
  {
    id: 'oka-12580',
    sku: '12580',
    plu: '113',
    barcode: '125800113',
    name: 'Krakoskiy kolbasa sur',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 180000,
    currency: 'UZS',
    unit: 'kg',
    stock: 15,
    shelfZone: 'kolbasa',
    visual: {
      model: 'salami_krak',
      shape: 'kolbasa',
      primaryColor: '#7f1d1d',
      secondaryColor: '#450a0a',
      accentColor: '#fbbf24',
      labelTitle: 'KRAKOSKIY',
      labelSubtitle: 'SUR KOLBASA'
    }
  },
  {
    id: 'oka-10710',
    sku: '10710',
    plu: '74',
    barcode: '107100074',
    name: 'Servelat dudlangan',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 80000,
    currency: 'UZS',
    unit: 'kg',
    stock: 18,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_servelat',
      shape: 'kolbasa',
      primaryColor: '#991b1b',
      secondaryColor: '#5c1414',
      accentColor: '#fde047',
      labelTitle: 'SERVELAT',
      labelSubtitle: 'DUDLANGAN'
    }
  },
  {
    id: 'oka-10041',
    sku: '10041',
    plu: '37',
    barcode: '100410037',
    name: 'Kolbasa qaynatma "saryog\'li"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 140000,
    currency: 'UZS',
    unit: 'kg',
    stock: 15,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_saryog',
      shape: 'kolbasa',
      primaryColor: '#e17c7c',
      secondaryColor: '#b94a4a',
      accentColor: '#fef08a',
      labelTitle: 'SARYOG\'LI',
      labelSubtitle: 'QAYNATMA'
    }
  },
  {
    id: 'oka-10036',
    sku: '10036',
    plu: '33',
    barcode: '100360033',
    name: 'Kolbasa dumba "dudlangan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 155000,
    currency: 'UZS',
    unit: 'kg',
    stock: 14,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_dumba',
      shape: 'kolbasa',
      primaryColor: '#881337',
      secondaryColor: '#4c0519',
      accentColor: '#f59e0b',
      labelTitle: 'DUMBA',
      labelSubtitle: 'DUDLANGAN'
    }
  },
  {
    id: 'oka-12487',
    sku: '12487',
    plu: '6',
    barcode: '124870006',
    name: 'Qazi Qozoq "dudlangan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 340000,
    currency: 'UZS',
    unit: 'kg',
    stock: 16,
    shelfZone: 'kolbasa',
    visual: {
      model: 'vac_qozoq',
      shape: 'qazi',
      primaryColor: '#5c2114',
      secondaryColor: '#361008',
      accentColor: '#f59e0b',
      labelTitle: 'QAZI',
      labelSubtitle: 'QOZOQ DUDL.'
    }
  },
  {
    id: 'oka-10005',
    sku: '10005',
    plu: '2',
    barcode: '100050002',
    name: 'Qazi ichakli "pishgan"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 320000,
    currency: 'UZS',
    unit: 'kg',
    stock: 18,
    shelfZone: 'kolbasa',
    visual: {
      model: 'vac_qazi',
      shape: 'qazi',
      primaryColor: '#7c2d12',
      secondaryColor: '#431407',
      accentColor: '#fcd34d',
      labelTitle: 'QAZI',
      labelSubtitle: 'PISHGAN'
    }
  },
  {
    id: 'oka-10018',
    sku: '10018',
    plu: '15',
    barcode: '100180015',
    name: 'Mol tandir rulet',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 310000,
    currency: 'UZS',
    unit: 'kg',
    stock: 14,
    shelfZone: 'kolbasa',
    visual: {
      model: 'roll_rulet',
      shape: 'rulet',
      primaryColor: '#8c3b1b',
      secondaryColor: '#59200c',
      accentColor: '#fde68a',
      labelTitle: 'TANDIR',
      labelSubtitle: 'MOL RULET'
    }
  },
  {
    id: 'oka-10043',
    sku: '10043',
    plu: '39',
    barcode: '100430039',
    name: 'Sosiska "sirli"',
    category: 'kolbasa',
    categoryLabel: 'Kolbasa va Qazi',
    price: 130000,
    currency: 'UZS',
    unit: 'kg',
    stock: 16,
    shelfZone: 'kolbasa',
    visual: {
      model: 'links_sosiska',
      shape: 'sosiska',
      primaryColor: '#dc6855',
      secondaryColor: '#a83e2e',
      accentColor: '#facc15',
      labelTitle: 'SOSISKA',
      labelSubtitle: 'SIRLI OKA'
    }
  },

  // =========================================================================
  // 5. POLKA (Uchburchak piramida taxlangan Oka Tushonka, Pasta, Kofe, Non)
  // =========================================================================
  {
    id: 'oka-10056',
    sku: '10056',
    plu: '10056',
    barcode: '100560000',
    name: 'Oka Tushonka mol 400ml',
    category: 'polka',
    categoryLabel: 'Quruq mahsulotlar',
    price: 80000,
    currency: 'UZS',
    unit: 'dona',
    stock: 24,
    shelfZone: 'polka',
    visual: {
      model: 'jar_mol',
      shape: 'tushonka',
      primaryColor: '#7f1d1d',
      secondaryColor: '#450a0a',
      accentColor: '#eab308',
      labelTitle: 'OKA',
      labelSubtitle: 'MOL TUSHONKA'
    }
  },
  {
    id: 'oka-13033',
    sku: '13033',
    plu: '13033',
    barcode: '130330000',
    name: 'Oka Ot tushonka 400ml',
    category: 'polka',
    categoryLabel: 'Quruq mahsulotlar',
    price: 100000,
    currency: 'UZS',
    unit: 'dona',
    stock: 24,
    shelfZone: 'polka',
    visual: {
      model: 'jar_ot',
      shape: 'tushonka',
      primaryColor: '#14532d',
      secondaryColor: '#052e16',
      accentColor: '#facc15',
      labelTitle: 'OKA OT',
      labelSubtitle: 'TUSHONKA 400'
    }
  },
  {
    id: 'oka-13222',
    sku: '13222',
    plu: '13222',
    barcode: '132226093',
    name: 'Barilla Spaghetti N5 450g',
    category: 'polka',
    categoryLabel: 'Quruq mahsulotlar',
    price: 18000,
    currency: 'UZS',
    unit: 'dona',
    stock: 20,
    shelfZone: 'polka',
    visual: {
      model: 'y_spag',
      shape: 'box',
      primaryColor: '#1e3a8a',
      secondaryColor: '#172554',
      accentColor: '#ef4444',
      labelTitle: 'BARILLA',
      labelSubtitle: 'N5 450G'
    }
  },
  {
    id: 'oka-12883',
    sku: '12883',
    plu: '12883',
    barcode: '128830580',
    name: 'Lavazza Qualita Oro 250g',
    category: 'polka',
    categoryLabel: 'Quruq mahsulotlar',
    price: 145000,
    currency: 'UZS',
    unit: 'dona',
    stock: 18,
    shelfZone: 'polka',
    visual: {
      model: 'k_oro',
      shape: 'box',
      primaryColor: '#ca8a04',
      secondaryColor: '#713f12',
      accentColor: '#fef08a',
      labelTitle: 'LAVAZZA',
      labelSubtitle: 'ORO 250G'
    }
  },
  {
    id: 'oka-13239',
    sku: '13239',
    plu: '13239',
    barcode: '132390736',
    name: 'Maxeev tomatli ketchup 300 g',
    category: 'polka',
    categoryLabel: 'Quruq mahsulotlar',
    price: 16000,
    currency: 'UZS',
    unit: 'dona',
    stock: 20,
    shelfZone: 'polka',
    visual: {
      model: 's_ketchup',
      shape: 'pouch',
      primaryColor: '#dc2626',
      secondaryColor: '#991b1b',
      accentColor: '#fef08a',
      labelTitle: 'MAXEEV',
      labelSubtitle: 'KETCHUP 300G'
    }
  },
  {
    id: 'oka-10596',
    sku: '10596',
    plu: '10596',
    barcode: '105960000',
    name: 'Katta patir non',
    category: 'non',
    categoryLabel: 'Non va pishiriqlar',
    price: 11000,
    currency: 'UZS',
    unit: 'dona',
    stock: 20,
    shelfZone: 'non',
    visual: {
      model: 'n_patir',
      shape: 'patir',
      primaryColor: '#d98c38',
      secondaryColor: '#9c5a18',
      accentColor: '#fef3c7',
      labelTitle: 'PATIR',
      labelSubtitle: 'ISSIQ NON'
    }
  },
  ...DEPARTMENT_PRODUCTS
];

export class MockPosProvider implements PosProvider {
  readonly providerName = 'OKA GO\'SHT Inventar • Aynex POS Ready';
  readonly isLivePos = false;
  private stockMap = new Map<string, number>();
  private orderCounter = 2048;

  constructor() {
    for (const p of OKA_GOSHT_CATALOG) {
      this.stockMap.set(p.sku, p.stock);
    }
  }

  async getCatalog(): Promise<ProductDTO[]> {
    return OKA_GOSHT_CATALOG.map((item) => ({
      ...item,
      stock: this.stockMap.get(item.sku) ?? item.stock,
      visual: { ...item.visual }
    }));
  }

  async validateStock(items: CartItemDTO[]): Promise<StockValidationResult> {
    const outOfStockSkus: string[] = [];
    for (const item of items) {
      const available = this.stockMap.get(item.sku) ?? 0;
      if (item.quantity > available) {
        outOfStockSkus.push(item.sku);
      }
    }
    return {
      valid: outOfStockSkus.length === 0,
      outOfStockSkus
    };
  }

  async createCheckoutOrder(payload: PosOrderPayload): Promise<PosOrderReceipt> {
    for (const item of payload.items) {
      const current = this.stockMap.get(item.sku) ?? 0;
      this.stockMap.set(item.sku, Math.max(0, current - item.quantity));
    }

    this.orderCounter += 1;
    const now = new Date();
    const receiptNumber = `OKA-${now.getFullYear()}-${String(this.orderCounter).padStart(6, '0')}`;
    const fiscalSign = `FM${Math.floor(10000000 + Math.random() * 89999999)}UZ`;

    return {
      receiptNumber,
      fiscalSign,
      status: 'PAID',
      storeName: 'OKA GO\'SHT • AYNEX 3D MARKET',
      terminalName: payload.posTerminalId,
      payload,
      paidAt: now.toISOString()
    };
  }
}
