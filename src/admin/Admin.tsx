import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORY_LABELS, type CustomRecord, packPicture } from '../custom/customProducts';
import { type Cutout, cutOut, readPicture } from '../custom/cutout';
import { type CustomShape, guessShape } from '../custom/shapes';
import type { CatalogPhotoMap } from '../core/catalogPhotos';
import { MockPosProvider } from '../integrations/mockPosProvider';
import { formatUzs, type ProductCategory, type ProductDTO } from '../integrations/posContract';
import { Preview3D } from './Preview3D';

/** Resize any phone JPG/PNG/WEBP to a crisp max 640px WebP data URL right in the browser. */
async function packCatalogPhoto(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const max = 640;
    const scale = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/webp', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const SHAPES: Array<[CustomShape, string, string]> = [
  ['box', 'Quti', "karobka, pachka"],
  ['round', 'Dumaloq', 'shisha, banka, kolbasa'],
  ['free', 'Erkin', "non, go'sht, yumshoq qadoq"]
];

/** The cut-out on a chequered ground, so that leftovers of the background are easy to see */
const CutView: React.FC<{ cut: Cutout }> = ({ cut }) => {
  const url = useMemo(() => {
    const { width, height } = cut.canvas;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d')!;
    g.drawImage(cut.canvas, 0, 0);
    const img = g.getImageData(0, 0, width, height);
    cut.mask.forEach((m, i) => (img.data[i * 4 + 3] = m * 255));
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }, [cut]);
  return <img className="cut" src={url} alt="Qirqilgan mahsulot" />;
};

export const Admin: React.FC = () => {
  const [tab, setTab] = useState<'catalog' | 'custom'>('catalog');
  const [catalog, setCatalog] = useState<ProductDTO[]>([]);
  const [photoMap, setPhotoMap] = useState<CatalogPhotoMap>({});
  const [catQuery, setCatQuery] = useState('');
  const [selectedProd, setSelectedProd] = useState<ProductDTO | null>(null);
  const [catPhotoData, setCatPhotoData] = useState<string>('');
  const [catNote, setCatNote] = useState<string>('');
  const [catBusy, setCatBusy] = useState(false);

  const [photo, setPhoto] = useState<ImageData | null>(null);
  const [tolerance, setTolerance] = useState(34);
  const [cut, setCut] = useState<Cutout | null>(null);
  const [shape, setShape] = useState<CustomShape>('box');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<'dona' | 'kg'>('dona');
  const [category, setCategory] = useState<ProductCategory>('polka');
  const [height, setHeight] = useState(20);
  const [depth, setDepth] = useState(7);
  const [list, setList] = useState<CustomRecord[]>([]);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [key, setKey] = useState('');
  const [askKey, setAskKey] = useState(false);

  const call = useCallback(
    async (path: string, init?: RequestInit): Promise<unknown> => {
      const res = await fetch(path, { ...init, headers: key ? { Authorization: `Bearer ${key}` } : {} }).catch(() => {
        throw new Error("Server javob bermayapti. Saytni \"npm run dev\" yoki \"npm start\" bilan oching");
      });
      const data = (await res.json().catch(() => ({ error: 'Server topilmadi' }))) as { error?: string };
      if (res.status === 401) setAskKey(true);
      if (!res.ok) throw new Error(data.error ?? `Xato ${res.status}`);
      return data;
    },
    [key]
  );

  const refresh = useCallback(async () => setList((await call('./api/products')) as CustomRecord[]), [call]);
  const refreshPhotos = useCallback(async () => {
    const map = (await call('./api/catalog-photos')) as CatalogPhotoMap;
    setPhotoMap(map || {});
  }, [call]);

  useEffect(() => {
    const provider = new MockPosProvider();
    provider.getCatalog().then(setCatalog).catch(() => {});
    refresh().catch((e: Error) => setMessage({ text: e.message, bad: true }));
    refreshPhotos().catch(() => {});
  }, [refresh, refreshPhotos]);

  const filteredCatalog = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    return catalog.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        (p.plu && p.plu.toLowerCase().includes(q))
      );
    });
  }, [catalog, catQuery]);

  const pickCatalogProd = (p: ProductDTO) => {
    setSelectedProd(p);
    setCatPhotoData('');
    setCatNote(photoMap[p.id]?.note ?? '');
    setMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveCatalogPhoto = async () => {
    if (!selectedProd) return;
    setCatBusy(true);
    setMessage(null);
    try {
      await call('./api/admin/catalog-photos', {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProd.id,
          image: catPhotoData || '',
          note: catNote.trim()
        })
      });
      await refreshPhotos();
      setCatPhotoData('');
      setMessage({ text: `"${selectedProd.name}" rasmi va ma'lumoti saqlandi!`, bad: false });
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    } finally {
      setCatBusy(false);
    }
  };

  const removeCatalogPhoto = async (p: ProductDTO) => {
    if (!window.confirm(`"${p.name}" rasmini o'chirasizmi?`)) return;
    try {
      await call(`./api/admin/catalog-photos/${p.id}`, { method: 'DELETE' });
      await refreshPhotos();
      if (selectedProd?.id === p.id) {
        setCatPhotoData('');
        setCatNote('');
      }
      setMessage({ text: `"${p.name}" rasmi o'chirildi`, bad: false });
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    }
  };

  const open = async (file: Blob | undefined | null) => {
    if (!file) return;
    setMessage(null);
    try {
      const img = await readPicture(file);
      const c = cutOut(img, tolerance);
      setPhoto(img);
      setCut(c);
      if (c) {
        const s = guessShape({ width: c.canvas.width, height: c.canvas.height, mask: c.mask });
        setShape(s);
      }
    } catch {
      setMessage({ text: "Bu faylni ochib bo'lmadi. JPG, PNG yoki WEBP rasm tanlang", bad: true });
    }
  };

  // a picture can also be pasted with Ctrl+V
  useEffect(() => {
    const paste = (e: ClipboardEvent) => void open(e.clipboardData?.files[0]);
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  });

  const recut = (value: number) => {
    setTolerance(value);
    if (photo) setCut(cutOut(photo, value));
  };

  const whole = Boolean(cut && photo && cut.mask.length > photo.width * photo.height * 0.97);
  const outline = useMemo(() => cut && { width: cut.canvas.width, height: cut.canvas.height, mask: cut.mask }, [cut]);

  const save = async () => {
    if (!cut) return;
    setBusy(true);
    setMessage(null);
    try {
      const body = JSON.stringify({
        name,
        price: Number(price.replace(/\D/g, '')),
        unit,
        category,
        shape,
        height,
        depth,
        image: packPicture(cut.canvas, cut.mask)
      });
      await call('./api/admin/products', { method: 'POST', body });
      await refresh();
      setMessage({ text: `"${name}" do'konga qo'shildi`, bad: false });
      setPhoto(null);
      setCut(null);
      setName('');
      setPrice('');
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: CustomRecord) => {
    if (!window.confirm(`"${p.name}" o'chirilsinmi? Qaytarib bo'lmaydi.`)) return;
    try {
      await call(`./api/admin/products/${p.id}`, { method: 'DELETE' });
      await refresh();
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    }
  };

  return (
    <main>
      <header>
        <h1>OKA GO&apos;SHT — Admin</h1>
        <a href="./">Do&apos;konni ochish</a>
      </header>

      <div className="admin-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'catalog'} className={tab === 'catalog' ? 'is-on' : ''} onClick={() => setTab('catalog')}>
          Katalog rasmlari ({Object.keys(photoMap).length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'custom'} className={tab === 'custom' ? 'is-on' : ''} onClick={() => setTab('custom')}>
          Yangi 3D mahsulot ({list.length}/18)
        </button>
      </div>

      {message && (
        <p className={message.bad ? 'note bad' : 'note good'} role="status" id="admin-message">
          {message.text}
        </p>
      )}
      {askKey && (
        <label className="field key">
          Admin kaliti
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
      )}

      {tab === 'catalog' && (
        <section className="cat-panel">
          <div className="cat-head">
            <input
              type="search"
              className="cat-search"
              placeholder="Mahsulot qidirish (kolbasa, pishloq, qazi, PLU)..."
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
            />
          </div>

          {selectedProd && (
            <div className="cat-editor">
              <div className="cat-editor-top">
                <div>
                  <b>{selectedProd.name}</b>
                  <span>
                    {selectedProd.categoryLabel} • {formatUzs(selectedProd.price)} / {selectedProd.unit}
                  </span>
                </div>
                <button type="button" onClick={() => setSelectedProd(null)}>
                  Yopish
                </button>
              </div>
              <div className="cat-editor-grid">
                <label className="cat-drop">
                  {catPhotoData || photoMap[selectedProd.id]?.image ? (
                    <img src={catPhotoData || photoMap[selectedProd.id]?.image} alt={selectedProd.name} />
                  ) : (
                    <span>Haqiqiy mahsulot rasmini tanlang (JPG/PNG/WEBP)</span>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        setCatPhotoData(await packCatalogPhoto(f));
                      } catch {
                        setMessage({ text: "Rasmni o'qib bo'lmadi", bad: true });
                      }
                    }}
                  />
                </label>
                <div className="cat-editor-fields">
                  <label className="field">
                    Qisqa ma&apos;lumot (tarkibi / halol / izoh)
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Masalan: 100% halol mol go'shtidan, yangi partiya"
                      value={catNote}
                      onChange={(e) => setCatNote(e.target.value)}
                    />
                  </label>
                  <div className="cat-editor-actions">
                    <button type="button" className="save" disabled={catBusy} onClick={() => void saveCatalogPhoto()}>
                      {catBusy ? 'Saqlanmoqda…' : 'Rasmni saqlash'}
                    </button>
                    {photoMap[selectedProd.id] && (
                      <button type="button" className="cat-del" onClick={() => void removeCatalogPhoto(selectedProd)}>
                        O&apos;chirish
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <ul className="list cat-list">
            {filteredCatalog.slice(0, 80).map((p) => {
              const entry = photoMap[p.id];
              return (
                <li key={p.id} className={selectedProd?.id === p.id ? 'is-selected' : ''}>
                  <div
                    className="thumb"
                    style={entry?.image ? { backgroundImage: `url(${entry.image})`, backgroundSize: 'cover' } : undefined}
                  >
                    {!entry?.image && <span className="thumb-empty">Rasm yo&apos;q</span>}
                  </div>
                  <div>
                    <b>{p.name}</b>
                    <span>
                      {formatUzs(p.price)} / {p.unit} • {p.categoryLabel}
                    </span>
                    {entry?.note && <small className="cat-note-preview">{entry.note}</small>}
                  </div>
                  <button type="button" onClick={() => pickCatalogProd(p)}>
                    {entry?.image ? 'Tahrirlash' : '+ Rasm'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === 'custom' && (
        <>
          <div className="work">
        <section>
          <label
            className={over ? 'drop over' : 'drop'}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void open(e.dataTransfer.files[0]);
            }}
          >
            {cut ? <CutView cut={cut} /> : <b>Rasmni shu yerga tashlang</b>}
            <span>{cut ? 'Boshqa rasm tanlash' : "yoki bosib tanlang. Mahsulot bir xil rangli fonda, to'liq ko'rinib tursin."}</span>
            <input
              type="file"
              accept="image/*"
              id="admin-file"
              onChange={(e) => {
                void open(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          {photo && (
            <label className="field">
              Fonni qirqish kuchi
              <input type="range" min={8} max={90} value={tolerance} onChange={(e) => recut(Number(e.target.value))} />
            </label>
          )}
          {photo && !cut && <p className="note bad">Mahsulot topilmadi: qirqish kuchini kamaytiring yoki boshqa fonda suratga oling.</p>}
          {whole && <p className="note bad">Fon qirqilmadi: qirqish kuchini oshiring.</p>}
        </section>

        {cut && outline && (
          <section>
            <Preview3D picture={cut.canvas} outline={outline} shape={shape} height={height / 100} depth={depth / 100} />
            <div className="shapes" role="radiogroup" aria-label="Shakli">
              {SHAPES.map(([id, title, hint]) => (
                <button key={id} type="button" role="radio" aria-checked={shape === id} onClick={() => setShape(id)}>
                  <b>{title}</b>
                  <span>{hint}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {cut && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="field">
              Nomi
              <input id="admin-name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="row">
              <label className="field">
                Narxi, so&apos;m
                <input id="admin-price" required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
              </label>
              <label className="field">
                Birligi
                <select value={unit} onChange={(e) => setUnit(e.target.value as 'dona' | 'kg')}>
                  <option value="dona">dona</option>
                  <option value="kg">kg</option>
                </select>
              </label>
            </div>
            <label className="field">
              Bo&apos;limi
              <select value={category} onChange={(e) => setCategory(e.target.value as ProductCategory)}>
                {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field">
                Balandligi, sm
                <input type="number" min={1} max={60} step="any" required value={height} onChange={(e) => setHeight(Number(e.target.value))} />
              </label>
              {shape !== 'round' && (
                <label className="field">
                  Qalinligi, sm
                  <input type="number" min={1} max={60} step="any" required value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
                </label>
              )}
            </div>
            <button type="submit" className="save" id="admin-save" disabled={busy}>
              {busy ? 'Saqlanmoqda…' : "Do'konga qo'shish"}
            </button>
          </form>
        )}
      </div>

      <h2>Qo&apos;shilganlar: {list.length} / 18</h2>
      {list.length === 0 && <p className="empty">Hali mahsulot qo&apos;shilmagan.</p>}
      <ul className="list">
        {list.map((p) => (
          <li key={p.id}>
            <div className="thumb" style={{ backgroundImage: `url(./api/products/${p.id}.webp)` }} />
            <div>
              <b>{p.name}</b>
              <span>
                {formatUzs(p.price)} / {p.unit}
              </span>
            </div>
            <button type="button" onClick={() => void remove(p)}>
              O&apos;chirish
            </button>
          </li>
        ))}
      </ul>
        </>
      )}
    </main>
  );
};
