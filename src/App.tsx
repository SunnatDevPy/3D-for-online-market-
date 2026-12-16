import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { SoundManager } from './audio/SoundManager';
import { CartStore } from './core/CartStore';
import { applyCatalogPhotos, loadCatalogPhotos } from './core/catalogPhotos';
import { loadCustomProducts } from './custom/customProducts';
import { shopStatus } from './core/workHours';
import { EventBus, GameMode } from './core/EventBus';
import { OnlineClient } from './online/OnlineClient';
import { nextTimeMode } from './core/settings';
import type { CarModel } from './world/traffic';
import { MockPosProvider } from './integrations/mockPosProvider';
import {
  CartItemDTO,
  formatQty,
  PaymentMethod,
  PosOrderPayload,
  PosOrderReceipt,
  ProductDTO
} from './integrations/posContract';
import { DoorRuntime } from './scene/SlidingDoors';
import { addCustomModels, getShopAssets, loadShopAssets } from './scene/assets';
import { EXPOSURE, GraphicsQuality, TONE_MAPPING } from './scene/SceneLight';
import { FlyingItemSpec } from './r3f/GltfProductCache';
import { CART_SLOT_COUNT, TrolleyVisualItem } from './r3f/GroundedTrolley';
import { buildStoreLayoutData, ItemPlacement, StoreLayoutResult, topPiece } from './r3f/StoreLayoutData';
import { DriveTelemetry, HoverTargetState, SceneBridge, StoreScene } from './r3f/StoreScene';
import { PosMonitorCanvas } from './r3f/StoreTextures';
import { CityMap, MiniMap, MINIMAP_SIZES } from './ui/CityMap';
import { GarageModal } from './ui/GarageModal';
import type { Place } from './world/city';
import { CAR_NAMES } from './world/garage';
import type { MapCarDot } from './scene/Outdoors';
import { OnlinePanel } from './ui/OnlinePanel';
import { ProductSearchModal } from './ui/ProductSearchModal';
import { QuickChat } from './ui/QuickChat';
import { RotatePhone } from './ui/RotatePhone';
import { SettingsPanel, TIME_MODE_NAMES } from './ui/SettingsPanel';
import { CompassHandle, ScanProgressState, ShopOverlay } from './ui/ShopOverlay';

/** Only play the car arrival cutscene if explicitly requested with ?kirish — real shoppers enter straight into the store! */
function arrivalWanted(): boolean {
  const q = new URLSearchParams(window.location.search);
  return q.has('kirish');
}

export const App: React.FC = () => {
  const posProvider = useMemo(() => new MockPosProvider(), []);
  const bus = useMemo(() => new EventBus(), []);
  const cart = useMemo(() => new CartStore(bus), [bus]);
  const sound = useMemo(() => new SoundManager(), []);
  const posMonitor = useMemo(() => new PosMonitorCanvas(), []);
  const online = useMemo(() => new OnlineClient(), []);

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
    lastQty: '',
    runningTotal: 0
  });
  /** Which overlay modal/panel is open */
  const [panel, setPanel] = useState<'online' | 'city' | 'garage' | 'search' | 'chat' | null>(null);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const [gpsTarget, setGpsTarget] = useState<Place | null>(null);
  const [searchTarget, setSearchTarget] = useState<ItemPlacement | null>(null);
  const [minimapSize, setMinimapSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('minimap_size'));
      if (Number.isInteger(saved) && saved >= 0 && saved < MINIMAP_SIZES.length) return saved;
    } catch {
      // ignore storage failure
    }
    return isTouchDefault ? 0 : 1;
  });
  const mapCarsRef = useRef<MapCarDot[]>([]);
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

  // Load real OKA GO'SHT catalog + admin-uploaded real photos from PosProvider & /api/catalog-photos
  useEffect(() => {
    let cancelled = false;
    setCatalogError(false);
    Promise.all([posProvider.getCatalog(), loadShopAssets(isTouchDefault), loadCustomProducts(), loadCatalogPhotos()])
      .then(([rawCat, shop, custom, photos]) => {
        if (cancelled) return;
        const cat = applyCatalogPhotos(rawCat, photos);
        const m = new Map<string, ProductDTO>();
        for (const p of [...cat, ...custom.map((c) => c.product)]) m.set(p.id, p);
        setCatalogMap(m);
        addCustomModels(custom);
        setLayout(buildStoreLayoutData(cat, shop.data, custom));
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

  // the door, the street and the title follow the clock of the shop
  const [status, setStatus] = useState(() => shopStatus());
  const wasOpen = useRef(status.open);
  useEffect(() => {
    const t = window.setInterval(() => {
      const next = shopStatus();
      setStatus((old) => (next.note === old.note ? old : next));
    }, 15_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (wasOpen.current === status.open) return;
    wasOpen.current = status.open;
    pushToast(status.open ? "Do'kon ochildi" : "Do'kon yopildi. Ichkaridagilar xaridni tugatishi mumkin", 'info');
  }, [status.open, pushToast]);

  // counted as a visitor from the moment you walk in, not while the title is on the screen
  const inside = mode !== 'title';
  useEffect(() => {
    if (!inside) return;
    online.start();
    return () => online.stop();
  }, [inside, online]);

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
      pushToast(`${item.product.name}${item.product.unit === 'kg' ? ', 0,5 kg' : ''} savatga tushdi`, 'success');
    },
    [cart, pushToast, sound]
  );

  const handleFlightArrive = useCallback(
    (id: number, product: ProductDTO) => {
      setFlights((prev) => prev.filter((f) => f.id !== id));
      setTrolleyItems((prev) => {
        if (prev.length >= CART_SLOT_COUNT) return prev;
        const used = new Set(prev.map((e) => e.slotIndex));
        let slot = 0;
        while (used.has(slot) && slot < CART_SLOT_COUNT) slot++;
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

  const handleQuickAddQty = useCallback(
    (item: ItemPlacement, qty: number) => {
      if (!cart.addProductQty(item.product, qty)) return;
      sound.playBasketDrop();
      setTrolleyItems((prev) => {
        if (prev.length >= CART_SLOT_COUNT) return prev;
        const used = new Set(prev.map((e) => e.slotIndex));
        let slot = 0;
        while (used.has(slot) && slot < CART_SLOT_COUNT) slot++;
        return [
          ...prev,
          {
            id: trolleyCounter.current++,
            product: item.product,
            slotIndex: slot,
            rotY: Math.random() * Math.PI * 2
          }
        ];
      });
      pushToast(`+ ${item.product.name} (${formatQty(qty, item.product.unit)})`, 'success');
    },
    [cart, pushToast, sound]
  );

  const handleSetItemQty = useCallback(
    (productId: string, qty: number) => {
      const prod = catalogMap.get(productId);
      cart.setProductQty(productId, qty, prod?.stock);
    },
    [cart, catalogMap]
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
        if (prev.length >= CART_SLOT_COUNT) return prev;
        return [
          ...prev,
          {
            id: trolleyCounter.current++,
            product: prod,
            slotIndex: prev.length % CART_SLOT_COUNT,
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
    setScanState({ active: true, scanned: 0, totalUnits: 0, lastItemName: items[0].name, lastQty: '', runningTotal: 0 });
    const token = ++scanAbort.current;

    void (async () => {
      // what is weighed goes over the scale once, the rest is scanned piece by piece
      const units: Array<{ prod: ProductDTO; sum: number; qty: string }> = [];
      for (const it of items) {
        const prod = catalogMap.get(it.productId);
        if (prod) {
          if (it.unit === 'kg') units.push({ prod, sum: it.lineTotal, qty: formatQty(it.quantity, 'kg') });
          else for (let i = 0; i < it.quantity; i++) units.push({ prod, sum: prod.price, qty: '' });
        }
      }
      const totalUnits = units.length;
      // the pace of a real cashier; a full trolley goes a little faster, so that nobody waits long
      const delay = Math.max(430, Math.min(820, 14_000 / totalUnits));
      let running = 0;

      for (let i = 0; i < totalUnits; i++) {
        if (token !== scanAbort.current) return;
        const { prod, sum, qty } = units[i];
        setBeltProduct({ ...prod }); // a copy, so that the same thing rides the belt again
        // first the thing slides over the belt, then comes the beep
        sound.playSlide(qty !== '');
        await new Promise<void>((r) => window.setTimeout(r, delay * 0.45));
        if (token !== scanAbort.current) return;
        running += sum;
        setScannerFlash((v) => v + 1);
        sound.playScannerBeep();
        posMonitor.renderScanning(prod.name, i + 1, totalUnits, running);
        setScanState({
          active: true,
          scanned: i + 1,
          totalUnits,
          lastItemName: prod.name,
          lastQty: qty,
          runningTotal: running
        });
        await new Promise<void>((r) => window.setTimeout(r, delay * 0.55));
      }

      if (token !== scanAbort.current) return;
      setBeltProduct(null);
      setScannerFlash(0);
      setScanState((prev) => ({ ...prev, active: false }));
    })();
  }, [cart, catalogMap, posMonitor, pushToast, sound]);

  const handleSkipScan = useCallback(() => {
    scanAbort.current++;
    setBeltProduct(null);
    setScannerFlash(0);
    setScanState((prev) => ({ ...prev, active: false }));
  }, []);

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
    pushToast('Yangi xarid boshlandi', 'success');
  }, [cart, posMonitor, pushToast]);

  const handleCompassUpdate = useCallback((dist: number, relRad: number) => {
    compassRef.current?.update(dist, (-relRad * 180) / Math.PI - 90);
  }, []);

  // the name above the head of the visitor, remembered on this device
  const [visitorName, setVisitorName] = useState(() => {
    try {
      return localStorage.getItem('ism') ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    online.me.name = visitorName.trim();
    try {
      localStorage.setItem('ism', visitorName.trim());
    } catch {
      // private window: the name lives as long as the page
    }
  }, [online, visitorName]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(settingsOpen);
  settingsRef.current = settingsOpen;

  const [driving, setDriving] = useState<CarModel | null>(null);
  const [nearCar, setNearCar] = useState<CarModel | null>(null);
  const speedRef = useRef<HTMLElement | null>(null);
  const gearRef = useRef<HTMLElement | null>(null);
  const rpmRef = useRef<HTMLElement | null>(null);
  const sigLeftRef = useRef<HTMLElement | null>(null);
  const sigRightRef = useRef<HTMLElement | null>(null);
  const driftRef = useRef<HTMLElement | null>(null);
  const fuelRef = useRef<HTMLElement | null>(null);
  const serviceStateRef = useRef({ refueling: false, washing: false, lowWarned: false });
  const handleSpeed = useCallback((t: DriveTelemetry) => {
    const text = String(Math.round(Math.abs(t.v) * 3.6));
    if (speedRef.current && speedRef.current.textContent !== text) speedRef.current.textContent = text;
    if (gearRef.current && gearRef.current.textContent !== t.gear) gearRef.current.textContent = t.gear;
    if (rpmRef.current) {
      const pct = Math.round(Math.max(0.08, Math.min(1, t.rpm)) * 100);
      rpmRef.current.style.width = `${pct}%`;
      rpmRef.current.dataset.zone = t.rpm > 0.86 ? 'red' : t.rpm > 0.66 ? 'amber' : 'ok';
    }
    if (sigLeftRef.current) sigLeftRef.current.classList.toggle('is-on', t.signal === -1 || t.signal === 2);
    if (sigRightRef.current) sigRightRef.current.classList.toggle('is-on', t.signal === 1 || t.signal === 2);
    if (driftRef.current) {
      const active = t.drift > 0.24 && Math.abs(t.v) > 2.4;
      driftRef.current.classList.toggle('is-active', active);
    }
    if (fuelRef.current) {
      const pct = Math.round(t.fuel);
      const label = t.washing ? '✨ Yuvilmoqda' : t.refueling ? `⛽ ${pct}% ↑` : `⛽ ${pct}%`;
      if (fuelRef.current.textContent !== label) fuelRef.current.textContent = label;
      fuelRef.current.dataset.state = t.washing
        ? 'wash'
        : t.refueling
          ? 'fill'
          : pct <= 12
            ? 'low'
            : pct <= 28
              ? 'warn'
              : 'ok';
    }
    const sv = serviceStateRef.current;
    if (sv.refueling && !t.refueling && t.fuel >= 99) {
      sound.playPaymentSuccess();
      pushToast("⛽ Bak to'ldi! (100%)", 'success');
    }
    sv.refueling = t.refueling;
    if (sv.washing && !t.washing && t.dirt <= 0.08) {
      sound.playPaymentSuccess();
      pushToast('✨ Mashina yaltirab ketdi! (Avtomoyka)', 'success');
    }
    sv.washing = t.washing;
    if (t.fuel < 15 && !sv.lowWarned) {
      sv.lowWarned = true;
      pushToast("⛽ Yoqilg'i kam qoldi! Xaritadan Zapravkaga boring", 'warn');
    } else if (t.fuel > 30) {
      sv.lowWarned = false;
    }
  }, [pushToast, sound]);

  const handleArriveSearch = useCallback(
    (item: ItemPlacement) => {
      setSearchTarget((cur) => (cur?.uid === item.uid ? null : cur));
      sound.playPaymentSuccess();
      pushToast(`🎯 Topildi: ${item.product.name}`, 'success');
    },
    [pushToast, sound]
  );

  const handleArriveGps = useCallback(
    (place: Place) => {
      setGpsTarget((cur) => (cur?.id === place.id ? null : cur));
      sound.playPaymentSuccess();
      pushToast(`Manzilga yetib keldingiz: ${place.name}`, 'success');
    },
    [pushToast, sound]
  );

  const handleResizeMinimap = useCallback((delta: -1 | 1) => {
    setMinimapSize((prev) => {
      const next = Math.max(0, Math.min(MINIMAP_SIZES.length - 1, prev + delta));
      try {
        localStorage.setItem('minimap_size', String(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  // Global hotkeys: M toggles Full City Map, G toggles Garage picker, 9 shrinks Minimap, 0 enlarges Minimap
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode !== 'shopping' || settingsRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

      if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        setPanel((p) => (p === 'city' ? null : 'city'));
        return;
      }
      if (e.code === 'KeyG' && !e.repeat) {
        e.preventDefault();
        setPanel((p) => (p === 'garage' ? null : 'garage'));
        return;
      }
      if (e.code === 'Slash' && !e.repeat) {
        e.preventDefault();
        setPanel((p) => (p === 'search' ? null : 'search'));
        return;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        setPanel((p) => (p === 'chat' ? null : 'chat'));
        return;
      }
      if (e.code === 'KeyT' && !e.repeat) {
        e.preventDefault();
        const next = nextTimeMode();
        pushToast(`Kun vaqti: ${TIME_MODE_NAMES[next]}`, 'info');
        return;
      }
      if ((e.code === 'Digit9' || e.code === 'Numpad9') && !e.repeat) {
        e.preventDefault();
        handleResizeMinimap(-1);
        return;
      }
      if ((e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) {
        e.preventDefault();
        handleResizeMinimap(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleResizeMinimap]);
  const handleArrived = useCallback(() => {
    setMode((m) => (m === 'arrive' ? 'shopping' : m));
    pushToast(status.open ? "Zinadan ko'tariling, eshik o'zi ochiladi" : `Do'kon yopiq. ${status.note}`, 'info');
  }, [pushToast, status.open, status.note]);

  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleFootstep = useCallback((snow: boolean) => sound.playFootstep(snow), [sound]);
  const handleJump = useCallback((landed: boolean) => sound.playJump(landed), [sound]);
  const handleAutoDoor = useCallback((opening: boolean) => sound.playAutoDoor(opening), [sound]);
  const handleClosedDoor = useCallback(
    () => pushToast(`Do'kon yopiq. ${status.note}`, 'warn'),
    [pushToast, status.note]
  );
  const handleMapEdge = useCallback(() => pushToast("Xarita shu yerda tugaydi, orqaga qayting", 'info'), [pushToast]);
  const handleToggleCart = useCallback(
    () => setMode((m) => (m === 'shopping' ? 'cart' : m === 'cart' ? 'shopping' : m)),
    []
  );
  const handleInteractCheckout = useCallback(() => {
    if (inCheckoutZone && cart.getTotalCount() > 0) handleEnterCheckout();
  }, [cart, handleEnterCheckout, inCheckoutZone]);
  const handleEscape = useCallback(() => {
    if (settingsRef.current) {
      setSettingsOpen(false);
      return;
    }
    if (panelRef.current !== null) {
      setPanel(null);
      return;
    }
    scanAbort.current++;
    setMode((m) => (m === 'cart' || m === 'checkout' || m === 'arrive' ? 'shopping' : m));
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
          camera={{ fov: 55, near: 0.08, far: 900, position: [1, 1.42, 14.4] }}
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
            online={online}
            sound={sound}
            mode={mode}
            quality={quality}
            takenUids={takenUids}
            trolleyItems={trolleyItems}
            flights={flights}
            hasItemsInCart={cartCount > 0}
            status={status}
            onClosedDoor={handleClosedDoor}
            onMapEdge={handleMapEdge}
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
            onJump={handleJump}
            onAutoDoor={handleAutoDoor}
            onToggleCart={handleToggleCart}
            onInteractCheckout={handleInteractCheckout}
            onEscape={handleEscape}
            driving={driving}
            paused={settingsOpen || panel === 'city' || panel === 'garage' || panel === 'search' || panel === 'chat'}
            onDrive={setDriving}
            onNearCar={setNearCar}
            onSpeed={handleSpeed}
            onNotice={pushToast}
            mapCarsRef={mapCarsRef}
            searchTarget={searchTarget}
            onArriveSearch={handleArriveSearch}
            onArrived={handleArrived}
            onReady={handleSceneReady}
            onSlow={handleSlow}
          />
        </Canvas>
      )}

      <ShopOverlay
        mode={mode}
        ready={sceneReady}
        muted={muted}
        touchEnabled={touchEnabled}
        providerLabel={posProvider.providerName}
        demo={!posProvider.isLivePos}
        status={status}
        cartItems={cartItems}
        cartCount={cartCount}
        cartTotal={cartTotal}
        hoverTarget={hoverTarget}
        inCheckoutZone={inCheckoutZone}
        onlinePanel={
          layout && (
            <>
              <OnlinePanel online={online} shop={getShopAssets().data} open={panel === 'online'} onToggle={() => setPanel((p) => (p === 'online' ? null : 'online'))} />
              <CityMap
                online={online}
                shop={getShopAssets().data}
                carsRef={mapCarsRef}
                open={panel === 'city'}
                driving={Boolean(driving)}
                gpsTarget={gpsTarget}
                onToggle={() => setPanel((p) => (p === 'city' ? null : 'city'))}
                onWalk={(place) => {
                  setPanel(null);
                  setGpsTarget(place);
                  bridgeRef.current?.walkTo(place);
                  pushToast(`${place.name}: boryapmiz`, 'info');
                }}
                onSetGps={(place) => {
                  setPanel(null);
                  setGpsTarget(place);
                  pushToast(`GPS marshrut: ${place.name}`, 'success');
                }}
                onClearGps={() => {
                  setGpsTarget(null);
                  pushToast('GPS marshrut bekor qilindi', 'info');
                }}
              />
              <GarageModal
                shop={getShopAssets().data}
                currentModel={driving}
                open={panel === 'garage'}
                onToggle={() => setPanel((p) => (p === 'garage' ? null : 'garage'))}
                onSelect={(model, color) => {
                  setPanel(null);
                  bridgeRef.current?.selectCar(model, color);
                  pushToast(`${CAR_NAMES[model]} tayyor!`, 'success');
                }}
              />
              <ProductSearchModal
                items={layout.items}
                takenUids={takenUids}
                open={panel === 'search'}
                onToggle={() => setPanel((p) => (p === 'search' ? null : 'search'))}
                onGuideToItem={(item) => {
                  setPanel(null);
                  setSearchTarget(item);
                  bridgeRef.current?.guideToItem(item);
                  pushToast(`🎯 Yo'l ko'rsatilmoqda: ${item.product.name}`, 'info');
                }}
                onQuickAdd={handleQuickAddQty}
              />
              <QuickChat
                online={online}
                open={panel === 'chat'}
                onToggle={() => setPanel((p) => (p === 'chat' ? null : 'chat'))}
              />
            </>
          )
        }
        miniMap={
          layout && panel !== 'city' && panel !== 'garage' && panel !== 'search' ? (
            <MiniMap
              online={online}
              shop={getShopAssets().data}
              carsRef={mapCarsRef}
              sizeIndex={minimapSize}
              driving={Boolean(driving)}
              touchEnabled={touchEnabled}
              gpsTarget={gpsTarget}
              onClearGps={() => setGpsTarget(null)}
              onArriveGps={handleArriveGps}
              onResize={handleResizeMinimap}
              onOpenFullMap={() => setPanel('city')}
            />
          ) : null
        }
        compassRef={compassRef}
        scanState={scanState}
        receipt={receipt}
        toasts={toasts}
        onStartShopping={() => {
          sound.start();
          if (arrivalWanted()) setMode('arrive');
          else {
            setMode('shopping');
            handleArrived();
          }
        }}
        onOpenSettings={() => {
          setPanel(null);
          setSettingsOpen(true);
        }}
        onToggleMute={() => setMuted(sound.toggleMute())}
        onOpenCart={() => setMode('cart')}
        onCloseCart={() => setMode('shopping')}
        onIncrementItem={handleIncrementItem}
        onDecrementItem={handleDecrementItem}
        onSetItemQty={handleSetItemQty}
        onPickHovered={() => bridgeRef.current?.pickHovered()}
        onPickWithQty={handleQuickAddQty}
        onGuideToCheckout={() => {
          setMode('shopping');
          bridgeRef.current?.guideToCheckout();
          pushToast("Kassaga boryapmiz", 'info');
        }}
        onEnterCheckout={handleEnterCheckout}
        onSkipScan={handleSkipScan}
        onReturnToShopping={() => {
          scanAbort.current++;
          setMode('shopping');
        }}
        onConfirmPayment={handleConfirmPayment}
        onNewSession={handleNewSession}
        onJump={() => bridgeRef.current?.jump()}
        driving={driving}
        nearCar={nearCar}
        speedRef={speedRef}
        gearRef={gearRef}
        rpmRef={rpmRef}
        sigLeftRef={sigLeftRef}
        sigRightRef={sigRightRef}
        driftRef={driftRef}
        fuelRef={fuelRef}
        searchTarget={searchTarget}
        onClearSearch={() => setSearchTarget(null)}
        onToggleCar={() => bridgeRef.current?.toggleCar()}
        onCycleDriveCam={() => bridgeRef.current?.cycleDriveCamera()}
        onHorn={() => bridgeRef.current?.horn()}
        onTouchHandbrake={(active) => bridgeRef.current?.setTouchHandbrake(active)}
        onSkipArrival={handleArrived}
        visitorName={visitorName}
        onVisitorName={setVisitorName}
        onTouchMove={(r, f, s) => bridgeRef.current?.setTouchMove(r, f, s)}
      />
      {settingsOpen && (
        <SettingsPanel
          quality={quality}
          onQuality={setQuality}
          touchEnabled={touchEnabled}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          muted={muted}
          onToggleMute={() => setMuted(sound.toggleMute())}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      <RotatePhone />
    </div>
  );
};
