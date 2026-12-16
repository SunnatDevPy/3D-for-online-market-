import React, { useEffect, useRef, useState } from 'react';
import { GameMode } from '../core/EventBus';
import {
  CartItemDTO,
  formatUzs,
  PaymentMethod,
  PosOrderReceipt
} from '../integrations/posContract';
import { GraphicsQuality } from '../scene/SceneLight';
import { HoverTargetState } from '../r3f/StoreScene';

export interface ScanProgressState {
  active: boolean;
  scanned: number;
  totalUnits: number;
  lastItemName: string;
  runningTotal: number;
}

export interface CompassHandle {
  update(distanceM: number, deg: number): void;
}

interface ShopOverlayProps {
  mode: GameMode;
  /** False while the 3D shop is still loading */
  ready: boolean;
  quality: GraphicsQuality;
  muted: boolean;
  touchEnabled: boolean;
  providerLabel: string;
  cartItems: CartItemDTO[];
  cartCount: number;
  cartTotal: number;
  hoverTarget: HoverTargetState;
  inCheckoutZone: boolean;
  /** Filled by the overlay; the 3D loop writes the compass here without a React render. */
  compassRef: React.MutableRefObject<CompassHandle | null>;
  scanState: ScanProgressState;
  receipt: PosOrderReceipt | null;
  toasts: Array<{ id: number; message: string; accent: 'info' | 'success' | 'warn' }>;
  onStartShopping: () => void;
  onToggleQuality: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onOpenCart: () => void;
  onCloseCart: () => void;
  onIncrementItem: (productId: string) => void;
  onDecrementItem: (productId: string) => void;
  onPickHovered: () => void;
  onGuideToCheckout: () => void;
  onEnterCheckout: () => void;
  onReturnToShopping: () => void;
  onConfirmPayment: (method: PaymentMethod) => Promise<void>;
  onNewSession: () => void;
  onTouchMove: (right: number, forward: number, sprint: boolean) => void;
}

export const ShopOverlay: React.FC<ShopOverlayProps> = ({
  mode,
  ready,
  quality,
  muted,
  touchEnabled,
  providerLabel,
  cartItems,
  cartCount,
  cartTotal,
  hoverTarget,
  inCheckoutZone,
  compassRef,
  scanState,
  receipt,
  toasts,
  onStartShopping,
  onToggleQuality,
  onToggleMute,
  onToggleTouch,
  onOpenCart,
  onCloseCart,
  onIncrementItem,
  onDecrementItem,
  onPickHovered,
  onGuideToCheckout,
  onEnterCheckout,
  onReturnToShopping,
  onConfirmPayment,
  onNewSession,
  onTouchMove
}) => {
  const [selectedPay, setSelectedPay] = useState<PaymentMethod>('card');
  const [paying, setPaying] = useState(false);
  const [showJson, setShowJson] = useState(false);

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

  // Virtual joystick state
  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyKnobRef = useRef<HTMLDivElement>(null);
  const joyTouchId = useRef<number | null>(null);
  const joyMouseDown = useRef(false);
  const joyCenter = useRef({ x: 0, y: 0 });
  const maxR = 46;

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
    }
    const norm = clamped / maxR;
    if (norm < 0.14) {
      onTouchMove(0, 0, false);
    } else {
      onTouchMove(kx / maxR, -ky / maxR, norm > 0.88);
    }
  };

  const resetStick = () => {
    joyTouchId.current = null;
    joyMouseDown.current = false;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0, 0, 0)';
    }
    onTouchMove(0, 0, false);
  };

  const hasTarget = Boolean(hoverTarget.item || hoverTarget.door);
  const payLabel: Record<PaymentMethod, string> = {
    card: 'Uzcard / Humo',
    qr: 'Click / Payme QR',
    cash: 'Naqd pul'
  };

  return (
    <div id="ui-root">
      {/* ==================== TITLE SCREEN ==================== */}
      {mode === 'title' && (
        <div className="title-overlay" id="title-overlay">
          <div className="title-card">
            <div className="brand-pill">
              <span className="brand-dot" />
              <span>OKA GO&apos;SHT • COZY 3D MARKET</span>
            </div>
            <h1>OKA GO&apos;SHT 3D Market</h1>
            <p className="title-sub">
              Yorug&apos; va qulay 3D do&apos;konimizda telejka bilan yuring, kolbasa, qazi, sirlar,
              xolodilnik va morozilnik eshiklarini ochib mahsulot tanlang va Aynex POS kassada
              to&apos;lang.
            </p>
            <div className="controls-grid">
              <div className="control-tip">
                <div className="control-tip-title">💻 Kompyuter</div>
                <div className="control-tip-desc">
                  <b>WASD</b> — yurish • <b>Sichqoncha</b> — qarash
                  <br />
                  <b>Bosish / E</b> — olish / eshik • <b>B</b> — savat
                </div>
              </div>
              <div className="control-tip">
                <div className="control-tip-title">📱 Telefon va Planshet</div>
                <div className="control-tip-desc">
                  <b>Chap joystick</b> — yurish • <b>Surish</b> — qarash
                  <br />
                  Ustiga <b>bosing</b> yoki <b>+ Savatga</b>
                </div>
              </div>
            </div>
            <button type="button" className="primary-cta" id="start-btn" disabled={!ready} onClick={onStartShopping}>
              {ready ? "Do'konga kirish →" : "Do'kon tayyorlanmoqda…"}
            </button>
            <div className="pos-ready-note">
              Katalog: <span className="mono">{providerLabel}</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SHOPPING HUD ==================== */}
      {mode === 'shopping' && (
        <div className="hud-layer" id="hud-root">
          <div className="hud-top">
            <div className="hud-left-cluster">
              <div className="hud-pill">
                <span className="brand-dot" />
                <span className="hud-brand">OKA GO&apos;SHT</span>
                <span className="hud-brand-text">• Aynex 3D</span>
              </div>

              {cartCount > 0 && (
                <button
                  type="button"
                  className="guide-kassa-btn"
                  id="guide-kassa-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (inCheckoutZone) onEnterCheckout();
                    else onGuideToCheckout();
                  }}
                >
                  <span ref={compassArrowRef} className="guide-arrow">
                    ➤
                  </span>
                  <span>Kassaga</span>
                  <span ref={compassDistRef} className="mono" />
                </button>
              )}
            </div>

            <div className="hud-right-cluster">
              {/* Quality Toggle (High / Low) for weak Android phones */}
              <button
                type="button"
                className={`quality-pill-btn ${quality === 'high' ? 'is-high' : 'is-low'}`}
                id="quality-toggle-btn"
                title="Grafika sifati (Yuqori / Past)"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleQuality();
                }}
              >
                {quality === 'high' ? '✨ Yuqori' : '⚡ Past'}
              </button>

              <button
                type="button"
                className={`hud-icon-btn ${touchEnabled ? 'is-active' : ''}`}
                id="touch-toggle-btn"
                title="Sensorli boshqaruv"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTouch();
                }}
              >
                📱
              </button>
              <button
                type="button"
                className="hud-icon-btn"
                id="mute-btn"
                title="Ovoz"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
              >
                {muted ? '🔇' : '🔊'}
              </button>
              <button
                type="button"
                className="cart-btn"
                id="cart-open-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCart();
                }}
              >
                <span>🛒</span>
                <span className="cart-count-badge tabular" id="cart-badge">
                  {cartCount}
                </span>
                <span className="cart-total-text tabular" id="cart-total-pill">
                  {formatUzs(cartTotal)}
                </span>
              </button>
            </div>
          </div>

          {/* Center Reticle */}
          <div className={`reticle ${hasTarget ? 'targeted' : ''}`} id="reticle" />

          {/* Cozy Hover / Aim Popup Card (name, price, "+ Savatga" button) */}
          {hasTarget && (
            <div className="hover-card" id="hover-card">
              {hoverTarget.door ? (
                <>
                  <div className="hover-cat">
                    {hoverTarget.door.kind === 'freezer_lid'
                      ? 'MOROZILNIK (-18°C)'
                      : 'XOLODILNIK / VITRINA'}
                  </div>
                  <div className="hover-name">
                    {hoverTarget.door.kind === 'freezer_lid' ? '❄️' : '🚪'} {hoverTarget.door.label}
                  </div>
                  <button
                    type="button"
                    className="hover-cta-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPickHovered();
                    }}
                  >
                    {hoverTarget.door.isOpen ? 'Yopish (E)' : 'Ochish (E)'}
                  </button>
                </>
              ) : hoverTarget.item ? (
                <>
                  <div className="hover-cat">
                    {hoverTarget.item.product.categoryLabel} • PLU {hoverTarget.item.product.plu}
                  </div>
                  <div className="hover-name">{hoverTarget.item.product.name}</div>
                  <div className="hover-price tabular">
                    {formatUzs(hoverTarget.item.product.price)} / {hoverTarget.item.product.unit}
                  </div>
                  <button
                    type="button"
                    className="hover-cta-btn"
                    id="hover-add-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPickHovered();
                    }}
                  >
                    + Savatga
                  </button>
                </>
              ) : null}
            </div>
          )}

          {/* Checkout Zone Banner */}
          {inCheckoutZone && (
            <div className="checkout-banner" id="checkout-banner">
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#15803d' }}>
                  Aynex POS Kassa
                </div>
                <div style={{ fontSize: 12, color: '#475569' }}>
                  {cartCount > 0
                    ? `${cartCount} ta • ${formatUzs(cartTotal)}`
                    : 'Avval rastadan mahsulot tanlang'}
                </div>
              </div>
              <button
                type="button"
                className="checkout-banner-btn"
                id="checkout-enter-btn"
                disabled={cartCount === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  onEnterCheckout();
                }}
              >
                {cartCount > 0 ? 'Hisob-kitob (F)' : "Savat bo'sh"}
              </button>
            </div>
          )}

          {!touchEnabled && (
            <div className="desktop-hint">
              WASD: Yurish • Sichqoncha bilan sudrang yoki bosing • E: Olish/Eshik • B: Savat • F:
              Kassa
            </div>
          )}

          {/* Touch Controls Layer (Phone & Tablet) */}
          {touchEnabled && (
            <div className="touch-layer is-visible">
              <div className="joystick-zone">
                <div
                  ref={joyBaseRef}
                  className="joystick-base"
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    const t = e.changedTouches[0];
                    if (!t || !joyBaseRef.current) return;
                    const rect = joyBaseRef.current.getBoundingClientRect();
                    joyCenter.current = {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2
                    };
                    joyTouchId.current = t.identifier;
                    updateStick(t.clientX, t.clientY);
                  }}
                  onTouchMove={(e) => {
                    if (joyTouchId.current === null) return;
                    for (let i = 0; i < e.changedTouches.length; i++) {
                      const t = e.changedTouches[i];
                      if (t.identifier === joyTouchId.current) {
                        updateStick(t.clientX, t.clientY);
                        break;
                      }
                    }
                  }}
                  onTouchEnd={resetStick}
                  onTouchCancel={resetStick}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (!joyBaseRef.current) return;
                    const rect = joyBaseRef.current.getBoundingClientRect();
                    joyCenter.current = {
                      x: rect.left + rect.width / 2,
                      y: rect.top + rect.height / 2
                    };
                    joyMouseDown.current = true;
                    updateStick(e.clientX, e.clientY);
                    const onMove = (ev: MouseEvent) => {
                      if (joyMouseDown.current) updateStick(ev.clientX, ev.clientY);
                    };
                    const onUp = () => {
                      resetStick();
                      window.removeEventListener('mousemove', onMove);
                      window.removeEventListener('mouseup', onUp);
                    };
                    window.addEventListener('mousemove', onMove);
                    window.addEventListener('mouseup', onUp);
                  }}
                >
                  <div ref={joyKnobRef} className="joystick-knob" />
                </div>
                <span className="joystick-hint">Yurish</span>
              </div>

              <div className="touch-actions">
                {cartCount > 0 && (
                  <button
                    type="button"
                    className="touch-checkout-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (inCheckoutZone) onEnterCheckout();
                      else onGuideToCheckout();
                    }}
                  >
                    <span>💳</span>
                    <span>Kassa</span>
                  </button>
                )}
                <button
                  type="button"
                  className={`touch-pick-btn ${hasTarget ? 'has-target' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPickHovered();
                  }}
                >
                  <span className="touch-btn-plus">+</span>
                  <span>Savatga</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TOASTS ==================== */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item ${t.accent}`}>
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
          <div className="cart-drawer">
            <div className="drawer-header">
              <h2>🛒 Aravachangiz</h2>
              <button type="button" className="close-btn" id="cart-close-btn" onClick={onCloseCart}>
                ✕
              </button>
            </div>
            <div className="cart-list">
              {cartItems.length === 0 ? (
                <div className="cart-empty">
                  <div style={{ fontSize: 38, marginBottom: 8 }}>🛒</div>
                  <div style={{ fontWeight: 800, color: '#1e293b' }}>
                    Aravachangiz hozircha bo&apos;sh
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    Rastalardan yoqqan mahsulotlarni tanlang
                  </div>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div className="cart-row" key={item.productId}>
                    <div className="cart-row-info">
                      <div className="cart-row-name">{item.name}</div>
                      <div className="cart-row-sub tabular">
                        {formatUzs(item.unitPrice)} × {item.quantity} ={' '}
                        <b style={{ color: '#15803d' }}>{formatUzs(item.lineTotal)}</b>
                      </div>
                    </div>
                    <div className="qty-controls">
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() => onDecrementItem(item.productId)}
                      >
                        −
                      </button>
                      <span className="qty-val tabular">{item.quantity}</span>
                      <button
                        type="button"
                        className="qty-btn"
                        onClick={() => onIncrementItem(item.productId)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="drawer-footer">
              <div className="total-line">
                <span>Jami summa</span>
                <strong className="tabular">{formatUzs(cartTotal)}</strong>
              </div>
              <button
                type="button"
                className="primary-cta"
                id="cart-go-checkout-btn"
                disabled={cartItems.length === 0}
                style={{ opacity: cartItems.length === 0 ? 0.45 : 1 }}
                onClick={onEnterCheckout}
              >
                Kassaga o&apos;tish →
              </button>
              <button type="button" className="secondary-btn" onClick={onCloseCart}>
                Xaridni davom ettirish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CHECKOUT & RECEIPT MODAL ==================== */}
      {(mode === 'checkout' || mode === 'receipt') && (
        <div className="modal-backdrop" id="modal-backdrop">
          <div className="checkout-card">
            {mode === 'checkout' && scanState.active && (
              <>
                <div className="brand-pill" style={{ marginBottom: 10 }}>
                  <span className="brand-dot" />
                  <span>AYNEX POS • KASSA SKANERI</span>
                </div>
                <h2 style={{ margin: '0 0 6px', fontSize: 20 }}>Mahsulotlar skanerlanmoqda...</h2>
                <div className="scan-progress-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: '#64748b' }}>Hozirgi mahsulot</span>
                    <span className="mono" style={{ color: '#b8292f', fontWeight: 700 }}>
                      {scanState.scanned} / {scanState.totalUnits}
                    </span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6 }}>
                    {scanState.lastItemName}
                  </div>
                  <div className="scan-bar-track">
                    <div
                      className="scan-bar-fill"
                      style={{
                        width: `${
                          scanState.totalUnits > 0
                            ? Math.round((scanState.scanned / scanState.totalUnits) * 100)
                            : 100
                        }%`
                      }}
                    />
                  </div>
                </div>
                <div className="total-line">
                  <span>Hisoblangan summa</span>
                  <strong className="tabular">{formatUzs(scanState.runningTotal)}</strong>
                </div>
              </>
            )}

            {mode === 'checkout' && !scanState.active && (
              <>
                <div className="drawer-header" style={{ marginBottom: 12 }}>
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#b8292f',
                        letterSpacing: '0.06em'
                      }}
                    >
                      AYNEX POS TERMINAL #01
                    </div>
                    <h2 style={{ margin: '2px 0 0' }}>To&apos;lovni tasdiqlash</h2>
                  </div>
                  <button type="button" className="close-btn" onClick={onReturnToShopping}>
                    ✕
                  </button>
                </div>

                <div
                  style={{
                    maxHeight: 165,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    marginBottom: 12
                  }}
                >
                  {cartItems.map((item) => (
                    <div
                      key={item.productId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: '#f8f5f0'
                      }}
                    >
                      <span>
                        {item.name} <span style={{ color: '#64748b' }}>×{item.quantity}</span>
                      </span>
                      <span className="tabular" style={{ fontWeight: 700 }}>
                        {formatUzs(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div
                  className="total-line"
                  style={{ padding: '10px 0', borderTop: '1px solid #e5e0d8' }}
                >
                  <span>Jami to&apos;lov</span>
                  <strong className="tabular">{formatUzs(cartTotal)}</strong>
                </div>

                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700, marginTop: 8 }}>
                  To&apos;lov usulini tanlang:
                </div>
                <div className="payment-methods">
                  {(['card', 'qr', 'cash'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pay-option ${selectedPay === m ? 'selected' : ''}`}
                      onClick={() => setSelectedPay(m)}
                    >
                      {m === 'card'
                        ? '💳 Uzcard / Humo'
                        : m === 'qr'
                          ? '📱 Click / Payme'
                          : '💵 Naqd pul'}
                    </button>
                  ))}
                </div>

                <div className="modal-actions">
                  <button type="button" className="secondary-btn" onClick={onReturnToShopping}>
                    ← Do&apos;konga qaytish
                  </button>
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
                    {paying ? 'Yuborilmoqda...' : `To'lash • ${formatUzs(cartTotal)}`}
                  </button>
                </div>
              </>
            )}

            {mode === 'receipt' && receipt && (
              <>
                <div style={{ textAlign: 'center' }}>
                  <div
                    className="brand-pill"
                    style={{
                      background: 'rgba(22,163,74,0.12)',
                      borderColor: 'rgba(22,163,74,0.35)',
                      color: '#15803d'
                    }}
                  >
                    ✓ TO&apos;LOV MUVAFFAQIYATLI YAKUNLANDI
                  </div>
                </div>

                <div className="receipt-paper">
                  <div className="receipt-head">
                    <h3>{receipt.storeName}</h3>
                    <div className="receipt-meta mono">
                      Chek: {receipt.receiptNumber} • Fiskal: {receipt.fiscalSign}
                      <br />
                      Terminal: {receipt.terminalName} •{' '}
                      {new Date(receipt.paidAt).toLocaleString('uz-UZ')}
                    </div>
                  </div>
                  <div className="receipt-items">
                    {receipt.payload.items.map((i) => (
                      <div className="receipt-line" key={i.productId}>
                        <span>
                          {i.name} ({i.quantity}×)
                        </span>
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {formatUzs(i.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div
                    className="receipt-line"
                    style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}
                  >
                    <span>To&apos;lov turi</span>
                    <span>{payLabel[receipt.payload.paymentMethod]}</span>
                  </div>
                  <div className="receipt-total">
                    <span>JAMI TO&apos;LANDI</span>
                    <span className="mono">{formatUzs(receipt.payload.total)}</span>
                  </div>
                  <div className="receipt-barcode" />
                </div>

                <button
                  type="button"
                  className="secondary-btn"
                  id="toggle-json-btn"
                  style={{ width: '100%' }}
                  onClick={() => setShowJson((v) => !v)}
                >
                  {showJson
                    ? '▲ Aynex POS API JSON ni yashirish'
                    : "▼ Aynex POS integratsiya JSON payloadini ko'rish"}
                </button>

                {showJson && (
                  <pre className="json-preview mono">
                    {JSON.stringify(receipt.payload, null, 2)}
                  </pre>
                )}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="primary-cta"
                    id="new-shop-btn"
                    onClick={() => {
                      setShowJson(false);
                      onNewSession();
                    }}
                  >
                    Yangi xarid boshlash 🛒
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
