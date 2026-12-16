import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { SoundManager } from './audio/SoundManager';
import { CartStore } from './core/CartStore';
import { EventBus, GameMode } from './core/EventBus';
import { MockPosProvider } from './integrations/mockPosProvider';
import {
  CartItemDTO,
  PaymentMethod,
  PosOrderPayload,
  PosOrderReceipt,
  ProductDTO
} from './integrations/posContract';
import { DoorRuntime } from './scene/SlidingDoors';
import { loadShopAssets } from './scene/assets';
import { EXPOSURE, GraphicsQuality, TONE_MAPPING } from './scene/SceneLight';
import { FlyingItemSpec } from './r3f/GltfProductCache';
import { TrolleyVisualItem } from './r3f/GroundedTrolley';
import { buildStoreLayoutData, ItemPlacement, StoreLayoutResult, topPiece } from './r3f/StoreLayoutData';
import { HoverTargetState, SceneBridge, StoreScene } from './r3f/StoreScene';
import { PosMonitorCanvas } from './r3f/StoreTextures';
import { CompassHandle, ScanProgressState, ShopOverlay } from './ui/ShopOverlay';

export const App: React.FC = () => {
  const posProvider = useMemo(() => new MockPosProvider(), []);
  const bus = useMemo(() => new EventBus(), []);
  const cart = useMemo(() => new CartStore(bus), [bus]);
  const sound = useMemo(() => new SoundManager(), []);
  const posMonitor = useMemo(() => new PosMonitorCanvas(), []);

  const isTouchDefault = useMemo(
    () =>
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches,
    []
  );

  // State
  const [layout, setLayout] = useState<StoreLayoutResult | null>(null);
  const [catalogMap, setCatalogMap] = useState<Map<string, ProductDTO>>(new Map());
  const [mode, setMode] = useState<GameMode>('title');
  const [quality, setQuality] = useState<GraphicsQuality>(isTouchDefault ? 'low' : 'high');
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(isTouchDefault);

  const [cartItems, setCartItems] = useState<CartItemDTO[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);

  const [takenUids, setTakenUids] = useState<Set<string>>(() => new Set());
  const [trolleyItems, setTrolleyItems] = useState<TrolleyVisualItem[]>([]);
  const [flights, setFlights] = useState<FlyingItemSpec[]>([]);

  const [hoverTarget, setHoverTarget] = useState<HoverTargetState>({ item: null, door: null });
  const [inCheckoutZone, setInCheckoutZone] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [scannerFlash, setScannerFlash] = useState(0);
  const [beltProduct, setBeltProduct] = useState<ProductDTO | null>(null);
  const [scanState, setScanState] = useState<ScanProgressState>({
    active: false,
    scanned: 0,
    totalUnits: 0,
    lastItemName: '',
    runningTotal: 0
  });
  const [receipt, setReceipt] = useState<PosOrderReceipt | null>(null);
  const [toasts, setToasts] = useState<
    Array<{ id: number; message: string; accent: 'info' | 'success' | 'warn' }>
  >([]);

  const bridgeRef = useRef<SceneBridge | null>(null);
  const flightCounter = useRef(1);
  const trolleyCounter = useRef(1);
  const toastCounter = useRef(1);
  const scanAbort = useRef(0);
  const sessionIdRef = useRef(`SES-${Date.now().toString(36).toUpperCase()}`);
  const compassRef = useRef<CompassHandle | null>(null);
  // Items already being picked: guards against a second press before React re-renders
  const pickedUids = useRef(new Set<string>());

  const pushToast = useCallback((message: string, accent: 'info' | 'success' | 'warn' = 'info') => {
    const id = toastCounter.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message, accent }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  }, []);

  // Load real OKA GO'SHT catalog from PosProvider
  useEffect(() => {
    let cancelled = false;
    setCatalogError(false);
    Promise.all([posProvider.getCatalog(), loadShopAssets(isTouchDefault)])
      .then(([cat, shop]) => {
        if (cancelled) return;
        const m = new Map<string, ProductDTO>();
        for (const p of cat) m.set(p.id, p);
        setCatalogMap(m);
        setLayout(buildStoreLayoutData(cat, shop.data));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('Katalog yuklanmadi', err);
        setCatalogError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [posProvider, catalogAttempt, isTouchDefault]);

  useEffect(() => {
    pickedUids.current = new Set(takenUids);
  }, [takenUids]);

  // Subscribe to CartStore events
  useEffect(() => {
    const offCart = bus.on('cart:updated', ({ items, totalCount, totalAmount }) => {
      setCartItems(items);
      setCartCount(totalCount);
      setCartTotal(totalAmount);
      if (mode !== 'checkout') {
        posMonitor.renderIdle(totalCount, totalAmount);
      }
    });
    const offToast = bus.on('toast:show', ({ message, accent }) => {
      pushToast(message, accent ?? 'info');
    });
    return () => {
      offCart();
      offToast();
    };
  }, [bus, mode, posMonitor, pushToast]);

  const handlePickItem = useCallback(
    (item: ItemPlacement) => {
      if (!item.fixed && pickedUids.current.has(item.uid)) return;
      const added = cart.addProduct(item.product);
      if (!added) return;
      if (!item.fixed) {
        pickedUids.current.add(item.uid);
        setTakenUids((prev) => new Set(prev).add(item.uid));
      }
      sound.playPick();
      const fid = flightCounter.current++;
      setFlights((prev) => [...prev, { id: fid, product: item.product, start: item.position }]);
      pushToast(`+1 ${item.product.name} telejkaga tushdi`, 'success');
    },
    [cart, pushToast, sound]
  );

  const handleFlightArrive = useCallback(
    (id: number, product: ProductDTO) => {
      setFlights((prev) => prev.filter((f) => f.id !== id));
      setTrolleyItems((prev) => {
        if (prev.length >= 16) return prev;
        const used = new Set(prev.map((e) => e.slotIndex));
        let slot = 0;
        while (used.has(slot) && slot < 16) slot++;
        return [
          ...prev,
          {
            id: trolleyCounter.current++,
            product,
            slotIndex: slot,
            rotY: Math.random() * Math.PI * 2
          }
        ];
      });
      sound.playBasketDrop();
    },
    [sound]
  );

  const handleToggleDoor = useCallback(
    (door: DoorRuntime) => {
      const opened = door.toggle();
      sound.playDoorToggle(opened);
      setHoverTarget((prev) =>
        prev.door && prev.door.id === door.id
          ? { item: null, door: { ...prev.door, isOpen: opened } }
          : prev
      );
      pushToast(`${door.label} ${opened ? 'ochildi' : 'yopildi'}`, 'info');
    },
    [pushToast, sound]
  );

  const handleIncrementItem = useCallback(
    (productId: string) => {
      const prod = catalogMap.get(productId);
      if (!prod || !layout) return;
      if (!cart.addProduct(prod)) return;
      // Hide one matching item on shelf
      const match = layout.items.find((i) => i.product.id === productId && !i.fixed && !takenUids.has(i.uid));
      if (match) {
        setTakenUids((prev) => new Set(prev).add(topPiece(layout.items, match, prev).uid));
      }
      setTrolleyItems((prev) => {
        if (prev.length >= 16) return prev;
        return [
          ...prev,
          {
            id: trolleyCounter.current++,
            product: prod,
            slotIndex: prev.length % 16,
            rotY: Math.random() * Math.PI * 2
          }
        ];
      });
      sound.playPick();
    },
    [cart, catalogMap, layout, sound, takenUids]
  );

  const handleDecrementItem = useCallback(
    (productId: string) => {
      cart.decrementProduct(productId);
      setTrolleyItems((prev) => {
        const idx = [...prev].reverse().findIndex((e) => e.product.id === productId);
        if (idx === -1) return prev;
        const realIdx = prev.length - 1 - idx;
        return prev.filter((_, i) => i !== realIdx);
      });
      if (layout) {
        // put back the one taken last: it was the top of the pile
        const own = new Set(layout.items.filter((i) => i.product.id === productId).map((i) => i.uid));
        const hidden = [...takenUids].reverse().find((uid) => own.has(uid));
        if (hidden) {
          setTakenUids((prev) => {
            const next = new Set(prev);
            next.delete(hidden);
            return next;
          });
        }
      }
    },
    [cart, layout, takenUids]
  );

  const handleEnterCheckout = useCallback(() => {
    const items = cart.getItems();
    if (items.length === 0) {
      pushToast("Kassaga o'tish uchun avval mahsulot tanlang", 'warn');
      return;
    }
    setMode('checkout');
    const token = ++scanAbort.current;

    void (async () => {
      const units: ProductDTO[] = [];
      for (const it of items) {
        const prod = catalogMap.get(it.productId);
        if (prod) {
          for (let i = 0; i < it.quantity; i++) units.push(prod);
        }
      }
      const totalUnits = units.length;
      const delay = totalUnits > 6 ? 190 : 300;
      let running = 0;

      for (let i = 0; i < totalUnits; i++) {
        if (token !== scanAbort.current) return;
        const prod = units[i];
        running += prod.price;
        setBeltProduct(prod);
        setScannerFlash((v) => v + 1);
        sound.playScannerBeep();
        posMonitor.renderScanning(prod.name, i + 1, totalUnits, running);
        setScanState({
          active: true,
          scanned: i + 1,
          totalUnits,
          lastItemName: prod.name,
          runningTotal: running
        });
        await new Promise<void>((r) => window.setTimeout(r, delay));
      }

      if (token !== scanAbort.current) return;
      setBeltProduct(null);
      setScannerFlash(0);
      setScanState((prev) => ({ ...prev, active: false }));
    })();
  }, [cart, catalogMap, posMonitor, pushToast, sound]);

  const handleConfirmPayment = useCallback(
    async (method: PaymentMethod) => {
      const items = cart.getItems();
      try {
        const valid = await posProvider.validateStock(items);
        if (!valid.valid) {
          pushToast("Ba'zi mahsulotlar omborda yetarli emas", 'warn');
          return;
        }

        const subtotal = cart.getTotalAmount();
        const payload: PosOrderPayload = {
          provider: posProvider.isLivePos ? 'aynex_pos' : 'mock',
          storeId: 'OKA-GOSHT-001',
          posTerminalId: 'AYX-TERM-01',
          externalSessionId: sessionIdRef.current,
          currency: 'UZS',
          paymentMethod: method,
          items: items.map((i) => ({
            productId: i.productId,
            sku: i.sku,
            plu: i.plu,
            barcode: i.barcode,
            name: i.name,
            quantity: i.quantity,
            unit: i.unit,
            unitPrice: i.unitPrice,
            lineTotal: i.lineTotal
          })),
          subtotal,
          discount: 0,
          total: subtotal,
          createdAt: new Date().toISOString()
        };

        const res = await posProvider.createCheckoutOrder(payload);
        sound.playPaymentSuccess();
        setReceipt(res);
        setMode('receipt');
      } catch (err) {
        console.error('Buyurtma yuborilmadi', err);
        pushToast("Aloqa uzildi: to'lov yuborilmadi, qayta urinib ko'ring", 'warn');
      }
    },
    [cart, posProvider, pushToast, sound]
  );

  const handleNewSession = useCallback(() => {
    scanAbort.current++;
    sessionIdRef.current = `SES-${Date.now().toString(36).toUpperCase()}`;
    cart.clear();
    setTakenUids(new Set());
    setTrolleyItems([]);
    setFlights([]);
    setReceipt(null);
    posMonitor.renderIdle(0, 0);
    bridgeRef.current?.resetPlayer();
    setMode('shopping');
    pushToast('Yangi xarid boshlandi! Yoqimli xaridlar!', 'success');
  }, [cart, posMonitor, pushToast]);

  const handleCompassUpdate = useCallback((dist: number, relRad: number) => {
    compassRef.current?.update(dist, (-relRad * 180) / Math.PI - 90);
  }, []);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleFootstep = useCallback(() => sound.playFootstep(), [sound]);
  const handleAutoDoor = useCallback((opening: boolean) => sound.playDoorToggle(opening), [sound]);
  const handleToggleCart = useCallback(
    () => setMode((m) => (m === 'shopping' ? 'cart' : m === 'cart' ? 'shopping' : m)),
    []
  );
  const handleInteractCheckout = useCallback(() => {
    if (inCheckoutZone && cart.getTotalCount() > 0) handleEnterCheckout();
  }, [cart, handleEnterCheckout, inCheckoutZone]);
  const handleEscape = useCallback(() => {
    scanAbort.current++;
    setMode((m) => (m === 'cart' || m === 'checkout' ? 'shopping' : m));
  }, []);

  // Drawing denser than the screen removes the last shimmer on thin details. If the computer cannot
  // keep up, AdaptiveResolution lowers it once and leaves it there.
  const [slow, setSlow] = useState(false);
  const handleSlow = useCallback(() => setSlow(true), []);
  const dpr: [number, number] = quality === 'high' ? (slow ? [1, 1.25] : [1.5, 2]) : slow ? [0.85, 1] : [1, 1.5];

  return (
    <div id="app">
      {catalogError && (
        <div className="catalog-error" role="alert">
          <p>Mahsulotlar yuklanmadi. Internetni tekshirib, qayta urinib ko&apos;ring.</p>
          <button
            type="button"
            className="primary-cta"
            onClick={() => setCatalogAttempt((n) => n + 1)}
          >
            Qayta urinish
          </button>
        </div>
      )}
      {layout && (
        <Canvas
          id="game-canvas"
          dpr={dpr}
          camera={{ fov: 55, near: 0.08, far: 55, position: [1, 1.42, 14.4] }}
          gl={{
            antialias: true, // "Past" draws straight to the screen; "Yuqori" uses MSAA in EffectComposer
            powerPreference: 'high-performance',
            toneMapping: TONE_MAPPING,
            toneMappingExposure: EXPOSURE,
            outputColorSpace: THREE.SRGBColorSpace
          }}
        >
          <StoreScene
            layout={layout}
            mode={mode}
            quality={quality}
            takenUids={takenUids}
            trolleyItems={trolleyItems}
            flights={flights}
            hasItemsInCart={cartCount > 0}
            posMonitor={posMonitor}
            scannerFlash={scannerFlash}
            beltProduct={beltProduct}
            bridgeRef={bridgeRef}
            onHoverChange={setHoverTarget}
            onPickItem={handlePickItem}
            onToggleDoor={handleToggleDoor}
            onFlightArrive={handleFlightArrive}
            onCheckoutZoneChange={setInCheckoutZone}
            onCompassUpdate={handleCompassUpdate}
            onFootstep={handleFootstep}
            onAutoDoor={handleAutoDoor}
            onToggleCart={handleToggleCart}
            onInteractCheckout={handleInteractCheckout}
            onEscape={handleEscape}
            onReady={handleSceneReady}
            onSlow={handleSlow}
          />
        </Canvas>
      )}

      <ShopOverlay
        mode={mode}
        ready={sceneReady}
        quality={quality}
        muted={muted}
        touchEnabled={touchEnabled}
        providerLabel={posProvider.providerName}
        cartItems={cartItems}
        cartCount={cartCount}
        cartTotal={cartTotal}
        hoverTarget={hoverTarget}
        inCheckoutZone={inCheckoutZone}
        compassRef={compassRef}
        scanState={scanState}
        receipt={receipt}
        toasts={toasts}
        onStartShopping={() => {
          setMode('shopping');
          pushToast(
            "Zinadan ko'tariling: eshik o'zi ochiladi. Telejka ichkarida kutyapti!",
            'info'
          );
        }}
        onToggleQuality={() => {
          setQuality((q) => {
            const next = q === 'high' ? 'low' : 'high';
            pushToast(
              next === 'high'
                ? '✨ Yuqori sifat yoqildi'
                : '⚡ Past sifat yoqildi (Telefonlar uchun maksimal FPS)',
              'info'
            );
            return next;
          });
        }}
        onToggleMute={() => setMuted(sound.toggleMute())}
        onToggleTouch={() => setTouchEnabled((v) => !v)}
        onOpenCart={() => setMode('cart')}
        onCloseCart={() => setMode('shopping')}
        onIncrementItem={handleIncrementItem}
        onDecrementItem={handleDecrementItem}
        onPickHovered={() => bridgeRef.current?.pickHovered()}
        onGuideToCheckout={() => {
          setMode('shopping');
          bridgeRef.current?.guideToCheckout();
          pushToast("Aynex POS kassaga yo'nalmoqda...", 'info');
        }}
        onEnterCheckout={handleEnterCheckout}
        onReturnToShopping={() => {
          scanAbort.current++;
          setMode('shopping');
        }}
        onConfirmPayment={handleConfirmPayment}
        onNewSession={handleNewSession}
        onTouchMove={(r, f, s) => bridgeRef.current?.setTouchMove(r, f, s)}
      />
    </div>
  );
};
