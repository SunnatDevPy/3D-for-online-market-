import React, { useSyncExternalStore } from 'react';
import { ProductThumb } from '../scene/thumbs';
import { type CartItemDTO, formatQty, formatUzs } from '../integrations/posContract';

const short = (n: number) => formatUzs(n).replace(" so'm", '');

/** A phone on its side has room for three lines */
const low = window.matchMedia('(max-height: 480px)');
const onTurn = (fn: () => void) => {
  low.addEventListener('change', fn);
  return () => low.removeEventListener('change', fn);
};

/** Small list in the corner: what is in the trolley and what it costs. A click opens the whole cart. */
export const MiniCart: React.FC<{ items: CartItemDTO[]; total: number; onOpen: () => void }> = ({ items, total, onOpen }) => {
  const lines = useSyncExternalStore(onTurn, () => low.matches) ? 3 : 5;
  if (items.length === 0) return null;
  const shown = items.slice(-lines).reverse(); // the newest on top
  const more = items.length - shown.length;
  return (
    <button
      type="button"
      className="mini-cart"
      id="mini-cart"
      title="Savatni ochish"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
    >
      {shown.map((i) => (
        <span className="mini-row" key={i.productId}>
          <ProductThumb model={i.visual.model} imageUrl={i.visual.imageUrl} size={lines === 3 ? 26 : 38} />
          <span className="mini-name">
            {i.name}
            <span className="mini-count">{formatQty(i.quantity, i.unit)}</span>
          </span>
          <span className="mini-sum">{short(i.lineTotal)}</span>
        </span>
      ))}
      {more > 0 && <span className="mini-more">yana {more} xil mahsulot</span>}
      <span className="mini-total">
        <span>Jami</span>
        <b>{formatUzs(total)}</b>
      </span>
    </button>
  );
};
