import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from './Icon';
import type { OnlineClient, Visitor } from '../online/OnlineClient';
import type { ShopData } from '../scene/assets';
import { insideShop, nearestPlace } from '../world/city';

/** Middle of each department, to say roughly where people are */
const PLACES: Array<[name: string, x: number, z: number]> = [
  ['Kolbasa va qazi', 2.9, -3.4],
  ['Sut mahsulotlari', 2.9, 4.1],
  ['Sirlar', -2.6, -0.7],
  ["Xom go'sht", -2.6, -5.5],
  ['Muzlatkichlar', 0.45, -2.8],
  ['Non va pishiriqlar', 0.3, -6.3],
  ['Kassa va quruq mahsulotlar', -1.2, 4.9],
  ['Kirish', 1.2, 7.2]
];

function placeOf({ x, z }: { x: number; z: number }): string {
  if (!insideShop({ x, z })) return `Ko'cha, ${nearestPlace(x, z).name}`;
  let best = PLACES[0];
  for (const p of PLACES) if (Math.hypot(x - p[1], z - p[2]) < Math.hypot(x - best[1], z - best[2])) best = p;
  return best[0];
}

const Floor: React.FC<{ shop: ShopData }> = React.memo(({ shop }) => (
  <>
    <rect x={shop.room.wallL} y={shop.room.z1} width={shop.room.wallR - shop.room.wallL} height={5.8} className="map-street" />
    <rect x={shop.room.wallL} y={shop.room.z0} width={shop.room.wallR - shop.room.wallL} height={shop.room.z1 - shop.room.z0} rx={0.15} className="map-floor" />
    {shop.fridges.map((f) => (
      <rect key={f.id} x={f.x - 0.35} y={f.z - f.length / 2} width={0.7} height={f.length} className="map-fridge" />
    ))}
    {[...shop.counters, ...shop.freezers].map((c) => (
      <rect key={c.id} x={c.x - c.width / 2} y={c.z - c.length / 2} width={c.width} height={c.length} rx={0.1} className="map-counter" />
    ))}
    {shop.obstacles.map(([x, z, w, d], i) => (
      <rect key={i} x={x - w / 2} y={z - d / 2} width={w} height={d} rx={0.06} className="map-counter" />
    ))}
  </>
));

const Map: React.FC<{ online: OnlineClient; shop: ShopData; others: Visitor[] }> = ({ online, shop, others }) => {
  const [me, setMe] = useState({ ...online.me });
  useEffect(() => {
    const t = window.setInterval(() => setMe({ ...online.me }), 200);
    return () => window.clearInterval(t);
  }, [online]);
  return (
    <svg className="online-map" viewBox="-6.4 -8.9 11 23.4" role="img" aria-label="Do'kon xaritasi">
      <Floor shop={shop} />
      {others.map((o) => (
        <circle key={o.id} cx={o.x} cy={o.z} r={0.3} className="map-other" />
      ))}
      <g transform={`translate(${me.x} ${me.z}) rotate(${(-me.yaw * 180) / Math.PI})`}>
        <path d="M 0 -0.95 L 0.32 -0.3 L -0.32 -0.3 Z" className="map-me" />
        <circle r={0.36} className="map-me" />
      </g>
    </svg>
  );
};

/** Pill with the number of people in the shop; opens a small map of where they are. */
export const OnlinePanel: React.FC<{ online: OnlineClient; shop: ShopData; open: boolean; onToggle: () => void }> = ({ online, shop, open, onToggle }) => {
  const { count, others } = useSyncExternalStore(online.subscribe, () => online.state);
  if (count === null) return null;

  const places: Record<string, number> = {};
  for (const o of others) places[placeOf(o)] = (places[placeOf(o)] ?? 0) + 1;
  return (
    <>
      <button
        type="button"
        className="hud-chip online-pill"
        id="online-btn"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <span className="online-dot" />
        <span className="tabular">{count}</span>
        <span className="online-word">onlayn</span>
      </button>
      {open && (
        <div className="online-panel" id="online-panel">
          <div className="online-head">
            <b>Do&apos;konda {count} kishi</b>
            <button type="button" className="close-btn" aria-label="Yopish" onClick={onToggle}>
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="online-body">
            <Map online={online} shop={shop} others={others} />
            <ul>
              <li>
                <i className="key-me" /> Siz: {placeOf(online.me)}
              </li>
              {Object.entries(places).map(([name, n]) => (
                <li key={name}>
                  <i className="key-other" /> {name}: {n}
                </li>
              ))}
              {others.length === 0 && <li className="online-empty">Hozir boshqa mijoz yo&apos;q</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
};
