import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon';
import { Key } from './Key';
import type { OnlineClient } from '../online/OnlineClient';
import type { ShopData } from '../scene/assets';
import type { MapCarDot } from '../scene/Outdoors';
import { CITY_PLACES, nearestPlace, streetRoute, type Place, type Spot } from '../world/city';
import { LAKE, PITCH, RING, SIDE_ROADS, YARDS } from '../world/district';

const line = (points: ReadonlyArray<Spot>) => points.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ');

/** Minimap size steps controlled by keys 9 (smaller) and 0 (larger) */
export const MINIMAP_SIZES = [
  { px: 132, span: 112, label: 'S' },
  { px: 184, span: 136, label: 'M' },
  { px: 248, span: 168, label: 'L' },
  { px: 320, span: 204, label: 'XL' }
] as const;

const Streets: React.FC<{ shop: ShopData }> = React.memo(({ shop }) => (
  <>
    <rect x={-180} y={-60} width={310} height={320} className="map-green" />
    <rect x={-150} y={8.5} width={242} height={26} className="map-street" />
    <rect x={8.5} y={-30} width={14} height={256} className="map-street" />
    <rect x={51.5} y={-30} width={21.5} height={110} className="map-street" />
    <polygon points={line(RING)} className="map-walk" />
    {SIDE_ROADS.map((r) => (
      <polyline key={r.name} points={line(r.line)} className="map-walk" />
    ))}
    <polygon points={line(RING)} className="map-curve" />
    {SIDE_ROADS.map((r) => (
      <polyline key={r.name} points={line(r.line)} className="map-curve" />
    ))}
    {YARDS.map(([x0, x1, z0, z1]) => (
      <rect key={x0} x={x0} y={z0} width={x1 - x0} height={z1 - z0} className="map-road" />
    ))}
    <polygon points={line(LAKE)} className="map-water" />
    <rect x={PITCH[0]} y={PITCH[2]} width={PITCH[1] - PITCH[0]} height={PITCH[3] - PITCH[2]} className="map-pitch" />
    <rect x={-56} y={32} width={34} height={34} className="map-green" />
    <circle cx={-39} cy={47} r={6.5} className="map-street" />
    <circle cx={-39} cy={47} r={2.4} className="map-water" />
    <rect x={-150} y={20.2} width={242} height={7.6} className="map-road" />
    <rect x={11.8} y={-30} width={7.6} height={256} className="map-road" />
    <rect x={55} y={-30} width={14.4} height={100} className="map-road" />
    <path d="M 62.2 -30 V 17 M 62.2 31 V 70" className="map-line" />
    <rect x={-12.4} y={15.4} width={20.8} height={4.8} className="map-road" />
    {shop.street.blocks
      .filter(([, , w, d]) => w > 6 && d > 6)
      .map(([x, z, w, d]) => (
        <rect key={`${x}:${z}`} x={x - w / 2} y={z - d / 2} width={w} height={d} rx={0.8} className="map-house" />
      ))}
    <rect x={shop.room.wallL} y={shop.room.z0} width={shop.room.wallR - shop.room.wallL} height={shop.room.z1 - shop.room.z0} rx={0.6} className="map-shop" />
  </>
));

/**
 * Always-visible live corner Minimap:
 * - Follows the player & zooms dynamically when driving
 * - Resizes via keys 9 (smaller) and 0 (larger) or its +/- buttons
 * - Supports North-Up and GTA Heading-Up rotating radar toggle
 * - Draws live cyan GPS route line + distance banner to active waypoint
 */
export const MiniMap: React.FC<{
  online: OnlineClient;
  shop: ShopData;
  carsRef: React.MutableRefObject<MapCarDot[]>;
  sizeIndex: number;
  driving: boolean;
  touchEnabled: boolean;
  gpsTarget: Place | null;
  onClearGps: () => void;
  onArriveGps: (place: Place) => void;
  onResize: (delta: -1 | 1) => void;
  onOpenFullMap: () => void;
}> = ({
  online,
  shop,
  carsRef,
  sizeIndex,
  driving,
  touchEnabled,
  gpsTarget,
  onClearGps,
  onArriveGps,
  onResize,
  onOpenFullMap
}) => {
  const [snap, setSnap] = useState<{ x: number; z: number; yaw: number; cars: MapCarDot[] }>({
    x: online.me.x,
    z: online.me.z,
    yaw: online.me.yaw,
    cars: []
  });
  const [rotateRadar, setRotateRadar] = useState(false);

  useEffect(() => {
    const sync = () => {
      const next = {
        x: online.me.x,
        z: online.me.z,
        yaw: online.me.yaw,
        cars: carsRef.current
      };
      setSnap(next);
      if (gpsTarget && Math.hypot(gpsTarget.x - next.x, gpsTarget.z - next.z) < 12) {
        onArriveGps(gpsTarget);
      }
    };
    sync();
    const id = window.setInterval(sync, 95);
    return () => window.clearInterval(id);
  }, [online, carsRef, gpsTarget, onArriveGps]);

  // Quantize GPS start point to 3m grid so route recomputes smoothly without churn
  const qx = Math.round(snap.x / 3) * 3;
  const qz = Math.round(snap.z / 3) * 3;
  const gpsPoints = useMemo(() => {
    if (!gpsTarget) return null;
    const path = streetRoute({ x: qx, z: qz }, gpsTarget);
    return line([{ x: qx, z: qz }, ...path]);
  }, [gpsTarget, qx, qz]);

  const [compactScreen, setCompactScreen] = useState(
    () => typeof window !== 'undefined' && (window.innerWidth <= 900 || window.innerHeight <= 500)
  );
  useEffect(() => {
    const onResize = () => setCompactScreen(window.innerWidth <= 900 || window.innerHeight <= 500);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const preset = MINIMAP_SIZES[Math.max(0, Math.min(MINIMAP_SIZES.length - 1, sizeIndex))];
  // Ultra-compact 78px corner radar on phones/small screens so it never crowds the 3D view
  const boxPx = touchEnabled || compactScreen ? 78 : preset.px;
  const span = driving ? preset.span * 1.26 : preset.span;
  const half = span / 2;
  const viewBox = `${(snap.x - half).toFixed(1)} ${(snap.z - half).toFixed(1)} ${span.toFixed(1)} ${span.toFixed(1)}`;
  const area = nearestPlace(snap.x, snap.z);
  const gpsDist = gpsTarget ? Math.max(1, Math.round(Math.hypot(gpsTarget.x - snap.x, gpsTarget.z - snap.z))) : 0;

  const headingDeg = (-snap.yaw * 180) / Math.PI;
  const mapRot = rotateRadar ? `rotate(${-headingDeg.toFixed(1)} ${snap.x.toFixed(1)} ${snap.z.toFixed(1)})` : undefined;
  const arrowRot = rotateRadar ? 0 : headingDeg;

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div
      className={`minimap-wrap${touchEnabled ? ' is-touch' : ''}${driving ? ' is-driving' : ''}`}
      style={{ width: `${boxPx}px` }}
    >
      {gpsTarget && (
        <div className="minimap-gps-pill" id="minimap-gps-pill">
          <span className="minimap-gps-text">
            <b>GPS:</b> {gpsTarget.name} • <em className="tabular">{gpsDist} m</em>
          </span>
          <button
            type="button"
            className="minimap-gps-close"
            aria-label="GPS marshrutni bekor qilish"
            onClick={stop(onClearGps)}
          >
            ×
          </button>
        </div>
      )}

      <div className="minimap-card-inner" id="minimap-card" style={{ width: `${boxPx}px` }} aria-label="Mini xarita">
        <div className="minimap-viewport" style={{ width: `${boxPx}px`, height: `${boxPx}px` }} onClick={stop(onOpenFullMap)}>
          <svg className="minimap-svg" viewBox={viewBox} role="img" aria-label="Mini xarita">
            <g transform={mapRot}>
              <Streets shop={shop} />
              {gpsPoints && <polyline points={gpsPoints} className="map-gps-route" />}
              {snap.cars.map((c, idx) => (
                <circle key={idx} cx={c.x} cy={c.z} r={c.own ? 2.1 : 1.7} className={c.own ? 'map-car-own' : 'map-car'} />
              ))}
              {CITY_PLACES.map((p) => (
                <circle key={p.id} cx={p.x} cy={p.z} r={gpsTarget?.id === p.id ? 4.2 : 2.3} className={gpsTarget?.id === p.id ? 'map-gps-pin' : 'map-pin-mini'} />
              ))}
            </g>
            <g transform={`translate(${snap.x} ${snap.z}) rotate(${arrowRot.toFixed(1)})`}>
              <circle r={5.4} className="map-me-halo" />
              <path d="M 0 -6.8 L 3.4 3.4 L 0 1.6 L -3.4 3.4 Z" className="map-me-arrow" />
            </g>
          </svg>
          <button
            type="button"
            className={`minimap-north${rotateRadar ? ' is-radar' : ''}`}
            title={rotateRadar ? 'Shimolga qaratish' : 'Radar (aylanuvchi) rejimi'}
            aria-label="Xarita yo'nalish rejimi"
            onClick={stop(() => setRotateRadar((v) => !v))}
          >
            {rotateRadar ? '◎' : 'N'}
          </button>
          <div className="minimap-bar" onClick={(e) => e.stopPropagation()}>
            <span className="minimap-area" title={area.name}>{area.name}</span>
            <div className="minimap-controls">
              <button
                type="button"
                className="minimap-btn"
                id="minimap-smaller-btn"
                title="Kichraytirish (9)"
                aria-label="Mini xaritani kichraytirish"
                disabled={sizeIndex <= 0}
                onClick={stop(() => onResize(-1))}
              >
                9−
              </button>
              <button
                type="button"
                className="minimap-btn"
                id="minimap-larger-btn"
                title="Kattalashtirish (0)"
                aria-label="Mini xaritani kattalashtirish"
                disabled={sizeIndex >= MINIMAP_SIZES.length - 1}
                onClick={stop(() => onResize(1))}
              >
                0+
              </button>
              <button
                type="button"
                className="minimap-btn is-accent"
                id="minimap-expand-btn"
                title="To'liq xarita (M)"
                aria-label="To'liq xaritani ochish"
                onClick={stop(onOpenFullMap)}
              >
                M
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Button in top HUD + Full Interactive City Map Modal (toggled with M key or button). */
export const CityMap: React.FC<{
  online: OnlineClient;
  shop: ShopData;
  carsRef: React.MutableRefObject<MapCarDot[]>;
  open: boolean;
  driving: boolean;
  gpsTarget: Place | null;
  onToggle: () => void;
  onWalk: (place: Place) => void;
  onSetGps: (place: Place) => void;
  onClearGps: () => void;
}> = ({ online, shop, carsRef, open, driving, gpsTarget, onToggle, onWalk, onSetGps, onClearGps }) => {
  const [snap, setSnap] = useState<{ x: number; z: number; yaw: number; cars: MapCarDot[] }>({
    x: online.me.x,
    z: online.me.z,
    yaw: online.me.yaw,
    cars: []
  });

  useEffect(() => {
    if (!open) return;
    const sync = () => {
      setSnap({
        x: online.me.x,
        z: online.me.z,
        yaw: online.me.yaw,
        cars: carsRef.current
      });
    };
    sync();
    const t = window.setInterval(sync, 140);
    return () => window.clearInterval(t);
  }, [online, carsRef, open]);

  const gpsPoints = useMemo(() => {
    if (!open || !gpsTarget) return null;
    const path = streetRoute({ x: snap.x, z: snap.z }, gpsTarget);
    return line([{ x: snap.x, z: snap.z }, ...path]);
  }, [open, gpsTarget, snap.x, snap.z]);

  return (
    <>
      <button
        type="button"
        className="hud-chip city-btn"
        id="city-btn"
        aria-expanded={open}
        aria-label="Xarita va joylar (M)"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <Icon name="pin" size={18} />
        <span className="city-word">Xarita</span>
        <Key>M</Key>
      </button>

      {open && (
        <div
          className="full-map-backdrop"
          id="full-map-modal"
          role="dialog"
          aria-modal="true"
          aria-label="To'liq shahar xaritasi"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggle();
          }}
        >
          <div className="full-map-card" id="city-panel" onClick={(e) => e.stopPropagation()}>
            <div className="full-map-head">
              <div className="full-map-title">
                <Icon name="pin" size={20} />
                <div>
                  <b>Shahar xaritasi</b>
                  <span>
                    <Key>M</Key> yopish • <Key>9</Key> / <Key>0</Key> mini xarita • Manzilni bosing —{' '}
                    {driving ? 'GPS marshrut chiziladi' : 'GPS yoki piyoda boring'}
                  </span>
                </div>
              </div>
              <div className="full-map-head-actions">
                {gpsTarget && (
                  <button type="button" className="gps-clear-btn" onClick={onClearGps}>
                    GPS tozalash
                  </button>
                )}
                <button type="button" className="close-btn" id="full-map-close-btn" aria-label="Yopish" onClick={onToggle}>
                  <Icon name="close" size={18} />
                </button>
              </div>
            </div>

            <div className="full-map-body">
              <div className="full-map-canvas-wrap">
                <svg className="full-map-svg" viewBox="-154 -22 252 248" role="img" aria-label="Ko'cha xaritasi">
                  <Streets shop={shop} />
                  {gpsPoints && <polyline points={gpsPoints} className="map-gps-route is-full" />}
                  {snap.cars.map((c, idx) => (
                    <circle key={idx} cx={c.x} cy={c.z} r={c.own ? 2.4 : 1.8} className={c.own ? 'map-car-own' : 'map-car'} />
                  ))}
                  {CITY_PLACES.map((p, i) => {
                    const isGps = gpsTarget?.id === p.id;
                    return (
                      <g
                        key={p.id}
                        className="full-map-pin"
                        transform={`translate(${p.x} ${p.z})`}
                        onClick={() => (driving ? onSetGps(p) : onWalk(p))}
                      >
                        <circle r={isGps ? 7.2 : 5.4} className={isGps ? 'map-gps-pin' : 'map-dot'} />
                        <text y={2.5} textAnchor="middle" className="map-number">
                          {i + 1}
                        </text>
                        <title>{p.name}</title>
                      </g>
                    );
                  })}
                  <g transform={`translate(${snap.x} ${snap.z}) rotate(${(-snap.yaw * 180) / Math.PI})`}>
                    <circle r={8.2} className="map-me-halo" />
                    <path d="M 0 -9.8 L 4.5 4.2 L 0 1.8 L -4.5 4.2 Z" className="map-me-arrow" />
                  </g>
                </svg>
                <div className="full-map-legend">
                  <span><i className="leg-me" /> Siz</span>
                  <span><i className="leg-gps" /> GPS yo&apos;l</span>
                  <span><i className="leg-shop" /> OKA GO&apos;SHT</span>
                  <span><i className="leg-own" /> Parkovka</span>
                  <span><i className="leg-car" /> Trafik</span>
                </div>
              </div>

              <div className="full-map-sidebar">
                <div className="full-map-sidehead">Qayerga boramiz?</div>
                <ol className="city-list full-map-list">
                  {CITY_PLACES.map((p, i) => (
                    <li key={p.id} className={gpsTarget?.id === p.id ? 'is-gps-row' : undefined}>
                      <div className="city-row-wrap">
                        <button type="button" className="city-row-main" onClick={() => (driving ? onSetGps(p) : onWalk(p))}>
                          <i>{i + 1}</i>
                          <span>
                            <b>{p.name}</b>
                            <small>{p.note}</small>
                          </span>
                          <em className="tabular">{Math.max(1, Math.round(Math.hypot(p.x - snap.x, p.z - snap.z)))} m</em>
                        </button>
                        {!driving && (
                          <button
                            type="button"
                            className="city-row-gps-btn"
                            title="GPS marshrut chizish"
                            onClick={() => onSetGps(p)}
                          >
                            GPS
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
