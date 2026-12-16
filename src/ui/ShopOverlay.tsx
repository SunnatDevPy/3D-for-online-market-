import React, { useEffect, useRef, useState } from 'react';
import { GameMode } from '../core/EventBus';
import { defaultProductNote } from '../core/catalogPhotos';
import { toggleFavorite, useFavorites } from '../core/favorites';
import { getProductPromo } from '../core/promos';
import type { ShopStatus } from '../core/workHours';
import type { ItemPlacement } from '../r3f/StoreLayoutData';
import {
  CartItemDTO,
  formatQty,
  formatUzs,
  PaymentMethod,
  PosOrderReceipt
} from '../integrations/posContract';
import { HoverTargetState } from '../r3f/StoreScene';
import { ProductThumb } from '../scene/thumbs';
import { Icon, OkaLogo, type IconName } from './Icon';
import { CAR_NAMES } from '../world/garage';
import type { CarModel } from '../world/traffic';
import { Key } from './Key';
import { Joystick } from './Joystick';
import { MiniCart } from './MiniCart';

export interface ScanProgressState {
  active: boolean;
  scanned: number;
  totalUnits: number;
  lastItemName: string;
  /** "1,5 kg" for what was weighed */
  lastQty: string;
  runningTotal: number;
}

export interface CompassHandle {
  update(distanceM: number, deg: number): void;
}

const PAY: Array<{ id: PaymentMethod; icon: IconName; name: string; note: string }> = [
  { id: 'card', icon: 'card', name: 'Uzcard / Humo', note: 'Plastik karta' },
  { id: 'qr', icon: 'qr', name: 'Click / Payme', note: 'QR-kod orqali' },
  { id: 'cash', icon: 'cash', name: 'Naqd pul', note: 'Kassada' }
];
const TOAST_ICON: Record<'info' | 'success' | 'warn', IconName> = { info: 'info', success: 'check', warn: 'warn' };

interface ShopOverlayProps {
  mode: GameMode;
  /** False while the 3D shop is still loading */
  ready: boolean;
  muted: boolean;
  touchEnabled: boolean;
  providerLabel: string;
  /** No real payment and stock behind it yet */
  demo: boolean;
  status: ShopStatus;
  cartItems: CartItemDTO[];
  cartCount: number;
  cartTotal: number;
  hoverTarget: HoverTargetState;
  inCheckoutZone: boolean;
  /** How many people are in the shop, and where */
  onlinePanel: React.ReactNode;
  /** Always-visible resizable corner minimap */
  miniMap?: React.ReactNode;
  /** Filled by the overlay; the 3D loop writes the compass here without a React render. */
  compassRef: React.MutableRefObject<CompassHandle | null>;
  scanState: ScanProgressState;
  receipt: PosOrderReceipt | null;
  toasts: Array<{ id: number; message: string; accent: 'info' | 'success' | 'warn' }>;
  onStartShopping: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onOpenCart: () => void;
  onCloseCart: () => void;
  onIncrementItem: (productId: string) => void;
  onDecrementItem: (productId: string) => void;
  onSetItemQty?: (productId: string, qty: number) => void;
  onPickHovered: () => void;
  onPickWithQty?: (item: ItemPlacement, qty: number) => void;
  onGuideToCheckout: () => void;
  onEnterCheckout: () => void;
  onReturnToShopping: () => void;
  onSkipScan: () => void;
  onConfirmPayment: (method: PaymentMethod) => Promise<void>;
  onNewSession: () => void;
  onJump: () => void;
  driving: CarModel | null;
  nearCar: CarModel | null;
  /** The number on the speedometer, written by the 3D loop */
  speedRef: React.MutableRefObject<HTMLElement | null>;
  /** Gear label (R / N / 1..6), written directly by the 3D loop */
  gearRef?: React.MutableRefObject<HTMLElement | null>;
  /** RPM bar fill element, written directly by the 3D loop */
  rpmRef?: React.MutableRefObject<HTMLElement | null>;
  /** Left & right turn signal indicator refs */
  sigLeftRef?: React.MutableRefObject<HTMLElement | null>;
  sigRightRef?: React.MutableRefObject<HTMLElement | null>;
  /** Drift badge toggled directly by the 3D loop without React re-renders */
  driftRef?: React.MutableRefObject<HTMLElement | null>;
  /** Fuel & Avtomoyka live badge ref */
  fuelRef?: React.MutableRefObject<HTMLElement | null>;
  /** Active product GPS guide from search */
  searchTarget?: ItemPlacement | null;
  onClearSearch?: () => void;
  onToggleCar: () => void;
  onCycleDriveCam?: () => void;
  onHorn: () => void;
  onTouchHandbrake?: (active: boolean) => void;
  onSkipArrival: () => void;
  visitorName: string;
  onVisitorName: (name: string) => void;
  onTouchMove: (right: number, forward: number, sprint: boolean) => void;
}

export const ShopOverlay: React.FC<ShopOverlayProps> = ({
  mode,
  ready,
  muted,
  touchEnabled,
  providerLabel,
  demo,
  status,
  cartItems,
  cartCount,
  cartTotal,
  hoverTarget,
  inCheckoutZone,
  onlinePanel,
  miniMap,
  compassRef,
  scanState,
  receipt,
  toasts,
  onStartShopping,
  onOpenSettings,
  onToggleMute,
  onOpenCart,
  onCloseCart,
  onIncrementItem,
  onDecrementItem,
  onSetItemQty,
  onPickHovered,
  onPickWithQty,
  onGuideToCheckout,
  onEnterCheckout,
  onReturnToShopping,
  onSkipScan,
  onConfirmPayment,
  onNewSession,
  onJump,
  driving,
  nearCar,
  speedRef,
  gearRef,
  rpmRef,
  sigLeftRef,
  sigRightRef,
  driftRef,
  fuelRef,
  searchTarget,
  onClearSearch,
  onToggleCar,
  onCycleDriveCam,
  onHorn,
  onTouchHandbrake,
  onSkipArrival,
  visitorName,
  onVisitorName,
  onTouchMove
}) => {
  const [selectedPay, setSelectedPay] = useState<PaymentMethod>('card');
  const [paying, setPaying] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const favorites = useFavorites();

  // Multi-touch mobile driving pedals state (left/right steering + gas/brake simultaneously!)
  const pedalRef = useRef({ left: false, right: false, gas: false, brake: false });
  const pushPedals = () => {
    const p = pedalRef.current;
    const right = (p.right ? 1 : 0) - (p.left ? 1 : 0);
    const forward = (p.gas ? 1 : 0) - (p.brake ? 1 : 0);
    onTouchMove(right, forward, false);
  };
  useEffect(() => {
    if (!driving) {
      pedalRef.current = { left: false, right: false, gas: false, brake: false };
    }
  }, [driving]);

  const compassArrowRef = useRef<HTMLSpanElement>(null);
  const compassDistRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    compassRef.current = {
      update(distanceM, deg) {
        if (compassArrowRef.current) {
          compassArrowRef.current.style.transform = `rotate(${deg.toFixed(1)}deg)`;
        }
        if (compassDistRef.current) {
          compassDistRef.current.textContent = `${Math.max(1, Math.round(distanceM))}m`;
        }
      }
    };
    return () => {
      compassRef.current = null;
    };
  }, [compassRef]);

  const { item, door } = hoverTarget;
  const hasTarget = Boolean(item || door);
  const payName = (id: PaymentMethod) => PAY.find((p) => p.id === id)!.name;
  const scannedModel = cartItems.find((i) => i.name === scanState.lastItemName)?.visual.model;
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div id="ui-root">
      {/* ==================== TITLE SCREEN ==================== */}
      {mode === 'title' && (
        <div className="title-overlay" id="title-overlay">
          <div className="title-body">
            <div className="title-main">
              <p className={`title-hours${status.open ? '' : ' closed'}`}>
                {status.open ? 'Ochiq' : 'Yopiq'}, {status.from} dan {status.to} gacha ishlaymiz
              </p>
              <h1>{status.open ? "Do'konga xush kelibsiz" : "Do'kon hozir yopiq"}</h1>
              <p className="title-sub">
                {status.open
                  ? "Do'kon ichida yuring, muzlatkichni oching, yoqqanini savatga soling va kassada to'lang."
                  : `${status.note}. Hozir ko'chadan tomosha qilishingiz mumkin, eshik yopiq.`}
              </p>
                <label className="title-name">
                  <span>Ismingiz (ixtiyoriy)</span>
                  <input
                    id="visitor-name"
                    type="text"
                    maxLength={16}
                    autoComplete="given-name"
                    placeholder="Masalan: Aziz"
                    value={visitorName}
                    onChange={(e) => onVisitorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && ready) onStartShopping();
                    }}
                  />
                  <small>Onlayn mijozlar uni tepangizda ko&apos;radi</small>
                </label>
              <button type="button" className="primary-cta title-cta" id="start-btn" disabled={!ready} onClick={onStartShopping}>
                {ready ? (status.open ? "Do'konga kirish" : "Tashqaridan ko'rish") : "Do'kon tayyorlanmoqda…"}
              </button>
              <button type="button" className="title-settings" id="title-settings-btn" onClick={onOpenSettings}>
                <Icon name="gear" size={18} /> Sozlamalar
              </button>
              {!ready && <span className="title-load" aria-hidden="true" />}
            </div>
            <ul className="title-tips">
              {touchEnabled ? (
                <>
                  <li>
                    <b>Yurish</b>
                    <span>Chapdagi doirani suring</span>
                  </li>
                  <li>
                    <b>Qarash</b>
                    <span>Ekranni barmoq bilan suring</span>
                  </li>
                  <li>
                    <b>Olish</b>
                    <span>Mahsulot ustiga bosing</span>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <b>Yurish</b>
                    <span>
                      <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key>
                    </span>
                  </li>
                  <li>
                    <b>Qarash</b>
                    <span>Sichqoncha bilan suring</span>
                  </li>
                  <li>
                    <b>Olish, eshik ochish</b>
                    <span>
                      <Key>E</Key> yoki bosing
                    </span>
                  </li>
                </>
              )}
            </ul>
          </div>
          <div className="title-note">{demo ? 'Namoyish versiyasi' : providerLabel}</div>
        </div>
      )}

      {/* ==================== THE CAR ARRIVES ==================== */}
      {mode === 'arrive' && (
        <button type="button" className="arrive-skip" id="arrive-skip-btn" onClick={onSkipArrival}>
          O&apos;tkazib yuborish
        </button>
      )}

      {/* ==================== SHOPPING HUD ==================== */}
      {mode === 'shopping' && (
        <div className="hud-layer" id="hud-root">
          <div className="hud-top">
            <div className="hud-left-cluster">
              <div className="hud-brand">
                <OkaLogo height={40} />
              </div>
              {onlinePanel}
              {cartCount > 0 && (
                <button
                  type="button"
                  className="hud-chip guide-kassa-btn"
                  id="guide-kassa-btn"
                  onClick={stop(inCheckoutZone ? onEnterCheckout : onGuideToCheckout)}
                >
                  <span ref={compassArrowRef} className="guide-arrow">
                    <Icon name="arrow" size={17} fill />
                  </span>
                  <span>Kassaga</span>
                  <span ref={compassDistRef} className="guide-dist tabular" />
                </button>
              )}
            </div>

            <div className="hud-right-cluster">
              <div className="hud-tools">
                <button type="button" className="tool-btn" id="settings-btn" title="Sozlamalar" aria-label="Sozlamalar" onClick={stop(onOpenSettings)}>
                  <Icon name="gear" />
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  id="mute-btn"
                  title={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
                  aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
                  onClick={stop(onToggleMute)}
                >
                  <Icon name={muted ? 'mute' : 'sound'} />
                </button>
              </div>
              <button type="button" className="cart-btn" id="cart-open-btn" aria-label="Savatni ochish" onClick={stop(onOpenCart)}>
                <Icon name="cart" size={21} />
                <span key={cartCount} className="cart-count-badge tabular" id="cart-badge">
                  {cartCount}
                </span>
                <span className="cart-total-text tabular" id="cart-total-pill">
                  {formatUzs(cartTotal)}
                </span>
              </button>
            </div>
          </div>

          <MiniCart items={cartItems} total={cartTotal} onOpen={onOpenCart} />
          {miniMap}
          {searchTarget && (
            <div className="search-gps-banner" id="search-gps-banner">
              <span>🎯 {searchTarget.product.name}</span>
              <button type="button" aria-label="Qidiruv GPS ni yopish" onClick={stop(() => onClearSearch?.())}>
                ×
              </button>
            </div>
          )}

          {!driving && <div className={`reticle ${hasTarget ? 'targeted' : ''}`} id="reticle" />}

          {/* What you look at, and the till when you stand at it: low in the middle, clear of the shelf */}
          <div className="dock">
            {driving && (
              <div className="speed-card" id="speed-card">
                <div className="speed-main-row">
                  <span className="sig-arrow" id="sig-left" ref={sigLeftRef} aria-hidden="true">◀</span>
                  <span className="gear-pill tabular" id="gear-badge" ref={gearRef}>1</span>
                  <div className="speed-now">
                    <b className="tabular" ref={speedRef}>
                      0
                    </b>
                    <span>km/soat</span>
                  </div>
                  <span className="sig-arrow" id="sig-right" ref={sigRightRef} aria-hidden="true">▶</span>
                  <span className="drift-badge" id="drift-badge" ref={driftRef}>
                    DRIFT
                  </span>
                  <span className="fuel-pill tabular" id="fuel-badge" ref={fuelRef}>
                    ⛽ 100%
                  </span>
                  <div className="speed-name">{CAR_NAMES[driving]}</div>
                  {onCycleDriveCam && (
                    <button type="button" className="drive-mini-btn" id="car-cam-btn" title="Kamera (V)" onClick={stop(onCycleDriveCam)}>
                      Kamera <Key>V</Key>
                    </button>
                  )}
                  <button type="button" className="drive-mini-btn" id="car-exit-btn" onClick={stop(onToggleCar)}>
                    Tushish <Key>F</Key>
                  </button>
                </div>
                <div className="rpm-track" aria-hidden="true">
                  <span className="rpm-fill" id="rpm-bar-fill" ref={rpmRef} />
                </div>
              </div>
            )}
            {nearCar && !driving && !hasTarget && (
              <div className="hover-card" id="car-card">
                <span className="thumb door-thumb">
                  <Icon name="car" size={28} />
                </span>
                <div className="hover-text">
                  <div className="hover-name">{CAR_NAMES[nearCar]}</div>
                  <div className="hover-cat">Sinab ko&apos;rish mumkin</div>
                </div>
                <button type="button" className="hover-cta-btn is-plain" id="car-enter-btn" onClick={stop(onToggleCar)}>
                  O&apos;tirish <Key>F</Key>
                </button>
              </div>
            )}
            {hasTarget && !driving && (
              <div className="hover-card" id="hover-card">
                {door ? (
                  <>
                    <span className="thumb door-thumb">
                      <Icon name={door.kind === 'freezer_lid' ? 'snow' : 'door'} size={28} />
                    </span>
                    <div className="hover-text">
                      <div className="hover-name">{door.label}</div>
                      <div className="hover-cat">{door.kind === 'freezer_lid' ? 'Morozilnik, −18 °C' : 'Sovuq vitrina'}</div>
                    </div>
                    <button type="button" className="hover-cta-btn is-plain" onClick={stop(onPickHovered)}>
                      {door.isOpen ? 'Yopish' : 'Ochish'} <Key>E</Key>
                    </button>
                  </>
                ) : item ? (
                  (() => {
                    const promo = getProductPromo(item.product);
                    const fav = favorites.has(item.product.id);
                    const isKg = item.product.unit === 'kg';
                    return (
                      <>
                        <ProductThumb model={item.product.visual.model} imageUrl={item.product.visual.imageUrl} size={64} />
                        <div className="hover-text">
                          <div className="hover-name">
                            {item.product.name}{' '}
                            {promo && <span className="promo-tag">AKSIYA {promo.badge}</span>}
                          </div>
                          <div className="hover-cat">{defaultProductNote(item.product)}</div>
                          <div className="hover-price tabular">
                            {promo && <s className="promo-old-price">{formatUzs(promo.originalPrice)}</s>}{' '}
                            {formatUzs(item.product.price)}{' '}
                            <small>/ {item.product.unit}</small>
                          </div>
                          {isKg && onPickWithQty && (
                            <div className="hover-weight-row">
                              {[0.5, 1, 1.5].map((w) => (
                                <button
                                  key={w}
                                  type="button"
                                  className="hover-weight-btn"
                                  onClick={stop(() => onPickWithQty(item, w))}
                                >
                                  +{w} kg
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className={`fav-icon-btn${fav ? ' is-fav' : ''}`}
                          aria-label={fav ? "Sevimlilardan olish" : "Sevimlilarga qo'shish"}
                          onClick={stop(() => toggleFavorite(item.product.id))}
                        >
                          {fav ? '♥' : '♡'}
                        </button>
                        <button type="button" className="hover-cta-btn" id="hover-add-btn" onClick={stop(onPickHovered)}>
                          Savatga <Key>E</Key>
                        </button>
                      </>
                    );
                  })()
                ) : null}
              </div>
            )}
            {inCheckoutZone && (
              <div className="checkout-banner" id="checkout-banner">
                <div>
                  <b>Kassa</b>
                  <span className="tabular">
                    {cartCount > 0 ? `${cartCount} ta mahsulot, ${formatUzs(cartTotal)}` : 'Avval mahsulot tanlang'}
                  </span>
                </div>
                <button
                  type="button"
                  className="checkout-banner-btn"
                  id="checkout-enter-btn"
                  disabled={cartCount === 0}
                  onClick={stop(onEnterCheckout)}
                >
                  {cartCount > 0 ? "To'lash" : "Savat bo'sh"} {cartCount > 0 && <Key>F</Key>}
                </button>
              </div>
            )}
          </div>

          {!touchEnabled && (
            <div className="desktop-hint">
              {driving ? (
                <>
                  <span>
                    <Key>W</Key>
                    <Key>S</Key> gaz, tormoz
                  </span>
                  <span>
                    <Key>A</Key>
                    <Key>D</Key> rul
                  </span>
                  <span>
                    <Key>Space</Key> drift
                  </span>
                  <span>
                    <Key>Q</Key>/<Key>E</Key>/<Key>X</Key> chiroq
                  </span>
                  <span>
                    <Key>L</Key> fara
                  </span>
                  <span>
                    <Key>V</Key> kamera
                  </span>
                  <span>
                    <Key>G</Key> garaj
                  </span>
                  <span>
                    <Key>M</Key> xarita
                  </span>
                </>
              ) : (
                <>
              <span>
                <Key>W</Key>
                <Key>A</Key>
                <Key>S</Key>
                <Key>D</Key> yurish
              </span>
              <span>
                <Key>Space</Key> sakrash
              </span>
              <span>
                <Key>E</Key> olish, ochish
              </span>
              <span>
                <Key>B</Key> savat
              </span>
              <span>
                <Key>G</Key> garaj
              </span>
              <span>
                <Key>M</Key> xarita
              </span>
              <span>
                <Key>9</Key>/<Key>0</Key> mini xarita
              </span>
              <span>
                <Key>V</Key> ko&apos;rinish
              </span>
                </>
              )}
            </div>
          )}

          {touchEnabled && (
            <div className="touch-layer is-visible">
              {driving ? (
                <div className="touch-steer-pad" id="touch-steer-pad">
                  <button
                    type="button"
                    className="touch-pedal-btn is-steer"
                    aria-label="Chapga burish"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      pedalRef.current.left = true;
                      pushPedals();
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      pedalRef.current.left = false;
                      pushPedals();
                    }}
                    onPointerCancel={() => {
                      pedalRef.current.left = false;
                      pushPedals();
                    }}
                    onPointerLeave={() => {
                      pedalRef.current.left = false;
                      pushPedals();
                    }}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    className="touch-pedal-btn is-steer"
                    aria-label="O'ngga burish"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      pedalRef.current.right = true;
                      pushPedals();
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      pedalRef.current.right = false;
                      pushPedals();
                    }}
                    onPointerCancel={() => {
                      pedalRef.current.right = false;
                      pushPedals();
                    }}
                    onPointerLeave={() => {
                      pedalRef.current.right = false;
                      pushPedals();
                    }}
                  >
                    ▶
                  </button>
                </div>
              ) : (
                <Joystick onMove={onTouchMove} />
              )}
              <div className="touch-actions">
                {driving && (
                  <div className="touch-drive-pedals">
                    <button type="button" className="touch-jump-btn" aria-label="Signal" onClick={stop(onHorn)}>
                      <Icon name="horn" size={22} />
                    </button>
                    <button
                      type="button"
                      className="touch-pedal-btn is-brake"
                      aria-label="Tormoz / Orqaga"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        pedalRef.current.brake = true;
                        pushPedals();
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        pedalRef.current.brake = false;
                        pushPedals();
                      }}
                      onPointerCancel={() => {
                        pedalRef.current.brake = false;
                        pushPedals();
                      }}
                      onPointerLeave={() => {
                        pedalRef.current.brake = false;
                        pushPedals();
                      }}
                    >
                      TORMOZ
                    </button>
                    <button
                      type="button"
                      className="touch-drift-btn"
                      aria-label="Ruchnoy tormoz / Drift"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onTouchHandbrake?.(true);
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        onTouchHandbrake?.(false);
                      }}
                      onPointerCancel={() => onTouchHandbrake?.(false)}
                      onPointerLeave={() => onTouchHandbrake?.(false)}
                    >
                      DRIFT
                    </button>
                    <button
                      type="button"
                      className="touch-pedal-btn is-gas"
                      aria-label="Gaz"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        pedalRef.current.gas = true;
                        pushPedals();
                      }}
                      onPointerUp={(e) => {
                        e.stopPropagation();
                        pedalRef.current.gas = false;
                        pushPedals();
                      }}
                      onPointerCancel={() => {
                        pedalRef.current.gas = false;
                        pushPedals();
                      }}
                      onPointerLeave={() => {
                        pedalRef.current.gas = false;
                        pushPedals();
                      }}
                    >
                      GAZ
                    </button>
                  </div>
                )}
                {cartCount > 0 && !driving && (
                  <button
                    type="button"
                    className="touch-checkout-btn"
                    onClick={stop(inCheckoutZone ? onEnterCheckout : onGuideToCheckout)}
                  >
                    <Icon name="card" size={19} />
                    <span>Kassa</span>
                  </button>
                )}
                {!driving && (
                  <button type="button" className="touch-jump-btn" aria-label="Sakrash" onClick={stop(onJump)}>
                    <Icon name="jump" size={24} />
                  </button>
                )}
                {!driving && (
                  <button
                    type="button"
                    className={`touch-pick-btn ${hasTarget ? 'has-target' : ''}`}
                    onClick={stop(onPickHovered)}
                  >
                    <Icon name={door ? (door.kind === 'freezer_lid' ? 'snow' : 'door') : 'plus'} size={27} />
                    <span>{door ? (door.isOpen ? 'Yopish' : 'Ochish') : 'Savatga'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TOASTS ==================== */}
      <div className="toast-container" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.accent}`}>
            <Icon name={TOAST_ICON[t.accent]} size={17} />
            {t.message}
          </div>
        ))}
      </div>

      {/* ==================== CART DRAWER ==================== */}
      {mode === 'cart' && (
        <div
          className="drawer-backdrop"
          id="cart-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseCart();
          }}
        >
          <div className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
            <div className="drawer-header">
              <h2 id="cart-title">
                Savat {cartCount > 0 && <span className="drawer-count tabular">{cartCount}</span>}
              </h2>
              <button type="button" className="close-btn" id="cart-close-btn" aria-label="Yopish" onClick={onCloseCart}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="cart-list">
              {cartItems.length === 0 ? (
                <div className="cart-empty">
                  <Icon name="cart" size={44} />
                  <b>Savat hozircha bo&apos;sh</b>
                  <span>Javonlardan yoqqan mahsulotni tanlang</span>
                </div>
              ) : (
                cartItems.map((i) => (
                  <div className="cart-row" key={i.productId}>
                    <ProductThumb model={i.visual.model} imageUrl={i.visual.imageUrl} size={60} />
                    <div className="cart-row-info">
                      <div className="cart-row-name">{i.name}</div>
                      <div className="cart-row-sub tabular">
                        {formatUzs(i.unitPrice)} / {i.unit}
                      </div>
                      <div className="cart-row-sum tabular">{formatUzs(i.lineTotal)}</div>
                      {i.unit === 'kg' && onSetItemQty && (
                        <div className="cart-weight-chips">
                          {[0.5, 1, 1.5, 2].map((w) => (
                            <button
                              key={w}
                              type="button"
                              className={`cart-w-chip${Math.abs(i.quantity - w) < 0.01 ? ' is-on' : ''}`}
                              onClick={() => onSetItemQty(i.productId, w)}
                            >
                              {w} kg
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="qty-controls">
                      <button type="button" className="qty-btn" aria-label="Kamaytirish" onClick={() => onDecrementItem(i.productId)}>
                        <Icon name="minus" size={16} />
                      </button>
                      <span className="qty-val tabular">{i.unit === 'kg' ? formatQty(i.quantity, 'kg') : i.quantity}</span>
                      <button type="button" className="qty-btn" aria-label="Ko'paytirish" onClick={() => onIncrementItem(i.productId)}>
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="drawer-footer">
              <div className="total-line">
                <span>Jami</span>
                <strong className="tabular">{formatUzs(cartTotal)}</strong>
              </div>
              <button type="button" className="primary-cta" id="cart-go-checkout-btn" disabled={cartItems.length === 0} onClick={onEnterCheckout}>
                Kassaga o&apos;tish
              </button>
              <button type="button" className="secondary-btn" onClick={onCloseCart}>
                Xaridni davom ettirish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CHECKOUT & RECEIPT ==================== */}
      {(mode === 'checkout' || mode === 'receipt') && (
        <div className="modal-backdrop" id="modal-backdrop">
          <div className="checkout-card" role="dialog" aria-modal="true">
            {mode === 'checkout' && scanState.active && (
              <>
                <h2>Mahsulotlar o&apos;tkazilmoqda</h2>
                <div className="scan-now">
                  <ProductThumb model={scannedModel} size={84} />
                  <div>
                    <b>{scanState.lastItemName}</b>
                    <span className="tabular">
                      {scanState.lastQty && `${scanState.lastQty}, `}
                      {scanState.scanned} / {scanState.totalUnits}
                    </span>
                  </div>
                </div>
                <div className="scan-bar-track">
                  <div
                    className="scan-bar-fill"
                    style={{ transform: `scaleX(${scanState.totalUnits > 0 ? scanState.scanned / scanState.totalUnits : 1})` }}
                  />
                </div>
                <div className="total-line">
                  <span>Hisob</span>
                  <strong className="tabular">{formatUzs(scanState.runningTotal)}</strong>
                </div>
                <button type="button" className="secondary-btn" id="scan-skip-btn" onClick={onSkipScan}>
                  Kutmasdan to&apos;lash
                </button>
              </>
            )}

            {mode === 'checkout' && !scanState.active && (
              <>
                <div className="drawer-header">
                  <h2>To&apos;lov</h2>
                  <button type="button" className="close-btn" aria-label="Yopish" onClick={onReturnToShopping}>
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="bill">
                  {cartItems.map((i) => (
                    <div className="bill-row" key={i.productId}>
                      <ProductThumb model={i.visual.model} size={36} />
                      <span className="bill-name">{i.name}</span>
                      <span className="bill-count tabular">{formatQty(i.quantity, i.unit)}</span>
                      <b className="tabular">{formatUzs(i.lineTotal)}</b>
                    </div>
                  ))}
                </div>
                <div className="payment-methods" role="radiogroup" aria-label="To'lov usuli">
                  {PAY.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={selectedPay === m.id}
                      className={`pay-option ${selectedPay === m.id ? 'selected' : ''}`}
                      onClick={() => setSelectedPay(m.id)}
                    >
                      <Icon name={m.icon} size={24} />
                      <b>{m.name}</b>
                      <span>{m.note}</span>
                    </button>
                  ))}
                </div>
                <div className="total-line">
                  <span>Jami</span>
                  <strong className="tabular">{formatUzs(cartTotal)}</strong>
                </div>
                <button
                  type="button"
                  className="primary-cta"
                  id="checkout-pay-btn"
                  disabled={paying}
                  onClick={async () => {
                    if (paying) return;
                    setPaying(true);
                    try {
                      await onConfirmPayment(selectedPay);
                    } finally {
                      setPaying(false);
                    }
                  }}
                >
                  {paying ? 'Yuborilmoqda…' : "To'lash"}
                </button>
                {demo && <p className="demo-note">Namoyish rejimi: haqiqiy pul yechilmaydi.</p>}
              </>
            )}

            {mode === 'receipt' && receipt && (
              <>
                <div className="paid">
                  <span className="paid-mark">
                    <Icon name="check" size={30} />
                  </span>
                  <h2>Rahmat, xaridingiz tayyor</h2>
                  {demo && <p className="demo-note">Namoyish rejimi: pul yechilmadi, chek namuna.</p>}
                </div>
                <div className="receipt-paper">
                  <div className="receipt-head">
                    <h3>{receipt.storeName}</h3>
                    <div className="receipt-meta tabular">
                      Chek {receipt.receiptNumber}
                      <br />
                      {new Date(receipt.paidAt).toLocaleString('uz-UZ')}, {receipt.terminalName}
                    </div>
                  </div>
                  <div className="receipt-items">
                    {receipt.payload.items.map((i) => (
                      <div className="receipt-line" key={i.productId}>
                        <span>
                          {i.name} <small className="tabular">{formatQty(i.quantity, i.unit)}</small>
                        </span>
                        <span className="tabular">{formatUzs(i.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="receipt-total">
                    <span>Jami</span>
                    <span className="tabular">{formatUzs(receipt.payload.total)}</span>
                  </div>
                  <div className="receipt-line receipt-how">
                    <span>{payName(receipt.payload.paymentMethod)}</span>
                    <span className="tabular">Fiskal belgi {receipt.fiscalSign}</span>
                  </div>
                  <div className="receipt-barcode" />
                </div>
                <button
                  type="button"
                  className="primary-cta"
                  id="new-shop-btn"
                  onClick={() => {
                    setShowJson(false);
                    onNewSession();
                  }}
                >
                  Yangi xarid boshlash
                </button>
                <button type="button" className="text-btn" id="toggle-json-btn" onClick={() => setShowJson((v) => !v)}>
                  {showJson ? "Kassa ma'lumotini yashirish" : "Kassaga yuboriladigan ma'lumot (dasturchi uchun)"}
                </button>
                {showJson && <pre className="json-preview">{JSON.stringify(receipt.payload, null, 2)}</pre>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
