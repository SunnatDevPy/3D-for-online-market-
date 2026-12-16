import React, { useEffect, useMemo, useRef, useState } from 'react';
import { defaultProductNote } from '../core/catalogPhotos';
import { toggleFavorite, useFavorites } from '../core/favorites';
import { getProductPromo } from '../core/promos';
import { formatUzs, type ProductCategory } from '../integrations/posContract';
import type { ItemPlacement } from '../r3f/StoreLayoutData';
import { ProductThumb } from '../scene/thumbs';
import { Icon } from './Icon';
import { Key } from './Key';

interface SearchEntry {
  item: ItemPlacement;
  count: number;
  promo: ReturnType<typeof getProductPromo>;
}

const KG_WEIGHTS = [0.25, 0.5, 1, 1.5, 2];

const FILTERS: Array<{ id: 'all' | 'promo' | 'fav' | ProductCategory; label: string }> = [
  { id: 'all', label: 'Barchasi' },
  { id: 'promo', label: '🔥 Aksiya' },
  { id: 'fav', label: '♥ Sevimlilar' },
  { id: 'kolbasa', label: 'Kolbasa' },
  { id: 'sirlar', label: 'Pishloq' },
  { id: 'gosht', label: "Go'sht" },
  { id: 'xolodilnik', label: 'Xolodilnik' },
  { id: 'polka', label: 'Polka' }
];

/** Complete store catalog, department browser, favorites, weight picker & 3D shelf GPS guide. */
export const ProductSearchModal: React.FC<{
  items: ItemPlacement[];
  takenUids: Set<string>;
  open: boolean;
  onToggle: () => void;
  onGuideToItem: (item: ItemPlacement) => void;
  onQuickAdd: (item: ItemPlacement, qty: number) => void;
}> = ({ items, takenUids, open, onToggle, onGuideToItem, onQuickAdd }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'promo' | 'fav' | ProductCategory>('all');
  const [pickingId, setPickingId] = useState<string | null>(null);
  const favorites = useFavorites();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPickingId(null);
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [open]);

  const entries = useMemo<SearchEntry[]>(() => {
    const map = new Map<string, SearchEntry>();
    for (const item of items) {
      if (!item.fixed && takenUids.has(item.uid)) continue;
      const existing = map.get(item.product.id);
      if (existing) {
        existing.count++;
      } else {
        map.set(item.product.id, {
          item,
          count: 1,
          promo: getProductPromo(item.product)
        });
      }
    }
    return [...map.values()];
  }, [items, takenUids]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (filter === 'promo' && !e.promo) return false;
        if (filter === 'fav' && !favorites.has(e.item.product.id)) return false;
        if (filter !== 'all' && filter !== 'promo' && filter !== 'fav' && e.item.product.category !== filter) return false;
        if (!q) return true;
        const p = e.item.product;
        return (
          p.name.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q) ||
          (p.plu && p.plu.toLowerCase().includes(q)) ||
          p.sku.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const af = favorites.has(a.item.product.id) ? 1 : 0;
        const bf = favorites.has(b.item.product.id) ? 1 : 0;
        if (bf !== af && filter === 'all' && !q) return bf - af;
        if (Boolean(b.promo) !== Boolean(a.promo)) return b.promo ? 1 : -1;
        return a.item.product.name.localeCompare(b.item.product.name);
      });
  }, [entries, query, filter, favorites]);

  const promoCount = useMemo(() => entries.filter((e) => e.promo).length, [entries]);
  const favCount = useMemo(() => entries.filter((e) => favorites.has(e.item.product.id)).length, [entries, favorites]);

  return (
    <>
      <button
        type="button"
        className="hud-chip search-chip-btn"
        id="search-open-btn"
        aria-expanded={open}
        aria-label="Katalog va qidirish (/)"
        title="Katalog va qidirish (/)"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <Icon name="search" size={17} />
        <span className="city-word">Katalog</span>
        <Key>/</Key>
      </button>

      {open && (
        <div
          className="full-map-backdrop"
          id="product-search-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Do'kon katalogi va qidirish"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggle();
          }}
        >
          <div className="search-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="full-map-head">
              <div className="full-map-title">
                <b>OKA GO&apos;SHT katalogi</b>
                <span>Tez savatga qo&apos;shing yoki GPS bilan rastaga boring</span>
              </div>
              <button type="button" className="close-btn" aria-label="Yopish" onClick={onToggle}>
                <Icon name="close" size={18} />
              </button>
            </header>

            <div className="search-input-bar">
              <Icon name="search" size={18} />
              <input
                ref={inputRef}
                id="product-search-input"
                type="search"
                placeholder="Kolbasa, pishloq, qazi, go'sht, sharbat..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape') onToggle();
                  if (e.key === 'Enter' && filtered[0]) onGuideToItem(filtered[0].item);
                }}
              />
              {query && (
                <button type="button" className="search-clear-btn" onClick={() => setQuery('')}>
                  ×
                </button>
              )}
            </div>

            <div className="search-filter-row" role="tablist" aria-label="Bo'limlar">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={`search-pill${filter === f.id ? ' is-active' : ''}${f.id === 'promo' ? ' is-promo' : ''}${f.id === 'fav' ? ' is-fav' : ''}`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  {f.id === 'promo' && promoCount > 0 ? ` (${promoCount})` : ''}
                  {f.id === 'fav' && favCount > 0 ? ` (${favCount})` : ''}
                </button>
              ))}
            </div>

            <div className="search-results">
              {filtered.length === 0 ? (
                <div className="search-empty">
                  {filter === 'fav'
                    ? "Hali sevimli mahsulot yo'q. Yurakcha (♥) belgisini bosing."
                    : 'Hech narsa topilmadi. Boshqa nom kiriting.'}
                </div>
              ) : (
                filtered.slice(0, 60).map(({ item, count, promo }) => {
                  const p = item.product;
                  const fav = favorites.has(p.id);
                  const showWeights = pickingId === p.id && p.unit === 'kg';
                  return (
                    <div
                      key={p.id}
                      className={`search-result-card${promo ? ' has-promo' : ''}`}
                      data-product-id={p.id}
                    >
                      <div className="search-result-row">
                        <ProductThumb model={p.visual.model} imageUrl={p.visual.imageUrl} size={46} />
                        <div className="search-result-main">
                          <div className="search-result-top">
                            <b>{p.name}</b>
                            {promo && <span className="promo-tag">AKSIYA {promo.badge}</span>}
                          </div>
                          <small className="search-note-line">{defaultProductNote(p)}</small>
                          <div className="search-price-line tabular">
                            {promo && <s className="promo-old-price">{formatUzs(promo.originalPrice)}</s>}
                            <strong>{formatUzs(p.price)}</strong>
                            <span>
                              / {p.unit} • {item.fixed ? 'Mavjud' : `${count} dona`}
                            </span>
                          </div>
                        </div>

                        <div className="search-row-actions">
                          <button
                            type="button"
                            className={`fav-icon-btn${fav ? ' is-fav' : ''}`}
                            aria-label={fav ? "Sevimlilardan olib tashlash" : "Sevimlilarga qo'shish"}
                            title="Sevimli"
                            onClick={() => toggleFavorite(p.id)}
                          >
                            {fav ? '♥' : '♡'}
                          </button>
                          <button
                            type="button"
                            className="search-gps-tag"
                            title="Rastagacha GPS"
                            onClick={() => onGuideToItem(item)}
                          >
                            <Icon name="pin" size={14} /> GPS
                          </button>
                          <button
                            type="button"
                            className="search-add-btn"
                            title={p.unit === 'kg' ? "Vazn tanlab savatga qo'shish" : "Savatga qo'shish"}
                            onClick={() => {
                              if (p.unit === 'kg') {
                                setPickingId((cur) => (cur === p.id ? null : p.id));
                              } else {
                                onQuickAdd(item, 1);
                              }
                            }}
                          >
                            + Savat
                          </button>
                        </div>
                      </div>

                      {showWeights && (
                        <div className="weight-picker-bar" role="group" aria-label="Vazn tanlash">
                          <span>Vazn tanlang:</span>
                          {KG_WEIGHTS.map((w) => (
                            <button
                              key={w}
                              type="button"
                              className="weight-chip"
                              onClick={() => {
                                onQuickAdd(item, w);
                                setPickingId(null);
                              }}
                            >
                              {w} kg
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
