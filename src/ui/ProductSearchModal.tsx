import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getProductPromo } from '../core/promos';
import { formatUzs, type ProductCategory } from '../integrations/posContract';
import type { ItemPlacement } from '../r3f/StoreLayoutData';
import { Icon } from './Icon';
import { Key } from './Key';

interface SearchEntry {
  item: ItemPlacement;
  count: number;
  promo: ReturnType<typeof getProductPromo>;
}

const FILTERS: Array<{ id: 'all' | 'promo' | ProductCategory; label: string }> = [
  { id: 'all', label: 'Barchasi' },
  { id: 'promo', label: '🔥 Aksiya' },
  { id: 'kolbasa', label: 'Kolbasa' },
  { id: 'sirlar', label: 'Pishloq' },
  { id: 'gosht', label: "Go'sht" },
  { id: 'xolodilnik', label: 'Xolodilnik' },
  { id: 'polka', label: 'Polka' }
];

/** Smart in-store product search with instant promo filter & 3D shelf GPS guidance. */
export const ProductSearchModal: React.FC<{
  items: ItemPlacement[];
  takenUids: Set<string>;
  open: boolean;
  onToggle: () => void;
  onGuideToItem: (item: ItemPlacement) => void;
}> = ({ items, takenUids, open, onToggle, onGuideToItem }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'promo' | ProductCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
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
        if (filter !== 'all' && filter !== 'promo' && e.item.product.category !== filter) return false;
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
        if (Boolean(b.promo) !== Boolean(a.promo)) return b.promo ? 1 : -1;
        return a.item.product.name.localeCompare(b.item.product.name);
      });
  }, [entries, query, filter]);

  const promoCount = useMemo(() => entries.filter((e) => e.promo).length, [entries]);

  return (
    <>
      <button
        type="button"
        className="hud-chip search-chip-btn"
        id="search-open-btn"
        aria-expanded={open}
        aria-label="Mahsulot qidirish (/)"
        title="Mahsulot qidirish (/)"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <Icon name="search" size={17} />
        <span className="city-word">Qidirish</span>
        <Key>/</Key>
      </button>

      {open && (
        <div
          className="full-map-backdrop"
          id="product-search-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Mahsulot qidirish"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggle();
          }}
        >
          <div className="search-modal-card" onClick={(e) => e.stopPropagation()}>
            <header className="full-map-head">
              <div className="full-map-title">
                <b>Mahsulot qidirish</b>
                <span>Tanlang — GPS sizni to&apos;g&apos;ri o&apos;sha rastaga olib boradi</span>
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
                placeholder="Kolbasa, pishloq, qazi, sharbat..."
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

            <div className="search-filter-row" role="tablist" aria-label="Kategoriyalar">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={`search-pill${filter === f.id ? ' is-active' : ''}${f.id === 'promo' ? ' is-promo' : ''}`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  {f.id === 'promo' && promoCount > 0 ? ` (${promoCount})` : ''}
                </button>
              ))}
            </div>

            <div className="search-results">
              {filtered.length === 0 ? (
                <div className="search-empty">Hech narsa topilmadi. Boshqa nom kiriting.</div>
              ) : (
                filtered.slice(0, 48).map(({ item, count, promo }) => (
                  <button
                    key={item.product.id}
                    type="button"
                    className={`search-result-row${promo ? ' has-promo' : ''}`}
                    data-product-id={item.product.id}
                    onClick={() => onGuideToItem(item)}
                  >
                    <div className="search-result-main">
                      <div className="search-result-top">
                        <b>{item.product.name}</b>
                        {promo && <span className="promo-tag">AKSIYA {promo.badge}</span>}
                      </div>
                      <small>
                        {item.product.categoryLabel} • {item.fixed ? 'Mavjud' : `${count} dona rastada`}
                      </small>
                    </div>
                    <div className="search-result-right">
                      <div className="search-price-col tabular">
                        {promo && <s className="promo-old-price">{formatUzs(promo.originalPrice)}</s>}
                        <strong>{formatUzs(item.product.price)}</strong>
                      </div>
                      <span className="search-gps-tag">
                        <Icon name="pin" size={14} /> GPS
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
