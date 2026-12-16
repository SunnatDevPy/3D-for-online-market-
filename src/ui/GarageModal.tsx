import React, { useState } from 'react';
import { Icon } from './Icon';
import { Key } from './Key';
import type { ShopData } from '../scene/assets';
import { CAR_NAMES, DEFAULT_CAR_COLORS } from '../world/garage';
import type { CarModel } from '../world/traffic';

interface GarageGroup {
  title: string;
  models: Array<{ model: CarModel; tag: string }>;
}

const GARAGE_GROUPS: GarageGroup[] = [
  {
    title: 'BMW — 10 ta afsonaviy model',
    models: [
      { model: 'bmw_e30', tag: '1988 • Klassik kupe' },
      { model: 'bmw_e34', tag: '1992 • Biznes sport' },
      { model: 'bmw_e38', tag: '1998 • Bumer 750iL' },
      { model: 'bmw_e39', tag: '2001 • V8 Angel Eyes' },
      { model: 'bmw_e46', tag: '2003 • M3 Drift kupe' },
      { model: 'bmw_e60', tag: '2006 • V10 M5' },
      { model: 'bmw_f90', tag: '2020 • M5 Competition' },
      { model: 'bmw_g82', tag: '2023 • M4 Competition' },
      { model: 'bmw_x5', tag: '2022 • X5 M SUV' },
      { model: 'bmw_x6', tag: '2023 • X6 M Kupe-SUV' }
    ]
  },
  {
    title: 'Mercedes-Benz & Superkarlar',
    models: [
      { model: 'amg', tag: 'AMG GT • Sport' },
      { model: 'g_class', tag: 'Gelandewagen • SUV' },
      { model: 's_class', tag: 'S-Class • Lyuks' },
      { model: 'e_class', tag: 'E-Class • Sedan' },
      { model: 'eqs', tag: 'EQS • Elektro' },
      { model: 'sport', tag: 'Superkar • 240 km/s' },
      { model: 'poyga', tag: 'Poyga • Maksimal tezlik' }
    ]
  }
];

const PAINT_CHOICES: Array<{ key: string; label: string }> = [
  { key: 'marina', label: 'Marina Bay' },
  { key: 'yamrang', label: 'Isle of Man' },
  { key: 'henna', label: 'Henna Qizil' },
  { key: 'gagat', label: 'Qora' },
  { key: 'oqish', label: 'Oq' },
  { key: 'laguna', label: 'Laguna Blue' },
  { key: 'mis', label: 'Mis Olov' },
  { key: 'kumushrang', label: 'Kumush' },
  { key: 'grafit', label: 'Grafit' },
  { key: 'orient', label: 'To\'q ko\'k' },
  { key: 'sariq', label: 'Sariq' },
  { key: 'bordo', label: 'Bordo' }
];

/** Top-bar Garage chip + Full Garage Car & Paint Picker Modal (toggled with G key). */
export const GarageModal: React.FC<{
  shop: ShopData;
  currentModel: CarModel | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (model: CarModel, color: string) => void;
}> = ({ shop, currentModel, open, onToggle, onSelect }) => {
  const [selectedColor, setSelectedColor] = useState<string | null>(null);

  const cssRgb = (key: string) => {
    const rgb = shop.street.paints[key];
    return rgb ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` : '#64748b';
  };

  return (
    <>
      <button
        type="button"
        className="hud-chip garage-btn"
        id="garage-btn"
        aria-expanded={open}
        aria-label="Garaj — mashina tanlash (G)"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <Icon name="car" size={18} />
        <span className="city-word">Garaj</span>
        <Key>G</Key>
      </button>

      {open && (
        <div
          className="full-map-backdrop"
          id="garage-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Garaj — BMW va Mercedes tanlash"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggle();
          }}
        >
          <div className="garage-card" onClick={(e) => e.stopPropagation()}>
            <div className="full-map-head">
              <div className="full-map-title">
                <Icon name="car" size={22} />
                <div>
                  <b>Garaj — Mashina tanlang</b>
                  <span>
                    <Key>G</Key> yopish • Istalgan BMW yoki Mercedes’ga o&apos;tiring va haydang
                  </span>
                </div>
              </div>
              <button type="button" className="close-btn" id="garage-close-btn" aria-label="Yopish" onClick={onToggle}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="garage-colors">
              <span className="garage-colors-label">Kuzov rangi:</span>
              <button
                type="button"
                className={`paint-chip-auto${selectedColor === null ? ' is-selected' : ''}`}
                onClick={() => setSelectedColor(null)}
              >
                Zavod rangi
              </button>
              {PAINT_CHOICES.filter((c) => shop.street.paints[c.key]).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`paint-swatch${selectedColor === c.key ? ' is-selected' : ''}`}
                  style={{ background: cssRgb(c.key) }}
                  title={c.label}
                  aria-label={c.label}
                  onClick={() => setSelectedColor(c.key)}
                />
              ))}
            </div>

            <div className="garage-scroll">
              {GARAGE_GROUPS.map((grp) => (
                <section key={grp.title} className="garage-section">
                  <h3>{grp.title}</h3>
                  <div className="garage-grid">
                    {grp.models.map(({ model, tag }) => {
                      const color = selectedColor ?? DEFAULT_CAR_COLORS[model] ?? 'qora';
                      const active = currentModel === model;
                      return (
                        <button
                          key={model}
                          type="button"
                          className={`garage-item${active ? ' is-active' : ''}`}
                          data-model={model}
                          onClick={() => onSelect(model, color)}
                        >
                          <span className="garage-dot" style={{ background: cssRgb(color) }} />
                          <span className="garage-info">
                            <b>{CAR_NAMES[model]}</b>
                            <small>{tag}</small>
                          </span>
                          <span className="garage-go">{active ? 'Rulda' : 'Tanlash'}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
