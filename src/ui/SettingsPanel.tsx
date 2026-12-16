import React, { useEffect, useRef } from 'react';
import { WORK_HOURS, clock } from '../core/workHours';
import { EXTRAS } from '../core/extras';
import { change, LIMITS, resetSettings, useSettings, type TimeMode, type View } from '../core/settings';
import type { GraphicsQuality } from '../scene/SceneLight';
import { Icon } from './Icon';
import { Key } from './Key';

export const VIEW_NAMES: Record<View, string> = { koz: "Ko'zdan", yelka: 'Yelkadan', uzoq: 'Uzoqdan' };
export const TIME_MODE_NAMES: Record<TimeMode, string> = {
  auto: 'Avto',
  day: 'Kunduz',
  sunset: 'Shom',
  night: 'Tun',
  cycle: 'Sikl'
};

interface SettingsPanelProps {
  quality: GraphicsQuality;
  onQuality: (q: GraphicsQuality) => void;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
}

const Choice = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) => (
  <fieldset className="set-row">
    <legend>{label}</legend>
    <div className="set-choice">
      {options.map(([v, name]) => (
        <label key={v} className={v === value ? 'is-on' : ''}>
          <input type="radio" name={label} value={v} checked={v === value} onChange={() => onChange(v)} />
          {name}
        </label>
      ))}
    </div>
  </fieldset>
);

const Slider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; text: string; onChange: (v: number) => void }> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  text,
  onChange
}) => (
  <div className="set-row">
    <label htmlFor={id}>{label}</label>
    <div className="set-slide">
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        style={{ '--part': `${(100 * (value - min)) / (max - min)}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output htmlFor={id} className="tabular">
        {text}
      </output>
    </div>
  </div>
);

const Switch: React.FC<{ id: string; label: string; on: boolean; onChange: () => void }> = ({ id, label, on, onChange }) => (
  <div className="set-row">
    <label htmlFor={id}>{label}</label>
    <button type="button" role="switch" id={id} aria-checked={on} className={`set-switch ${on ? 'is-on' : ''}`} onClick={onChange}>
      <span>{on ? 'Yoqilgan' : "O'chirilgan"}</span>
      <i />
    </button>
  </div>
);

const KEYS: Array<[keys: string[], what: string]> = [
  [['W', 'A', 'S', 'D'], 'Yurish'],
  [['Shift'], 'Yugurish'],
  [['Space'], 'Sakrash'],
  [['E'], 'Mahsulotni olish, eshikni ochish'],
  [['/'], 'Mahsulot qidirish (GPS)'],
  [['C'], 'Tezkor chat / emoji'],
  [['B'], 'Savatni ochish'],
  [['G'], 'Garaj (BMW / Mercedes)'],
  [['M'], 'Shahar xaritasi va GPS'],
  [['T'], 'Kun / Shom / Tun almashishi'],
  [['F'], EXTRAS.driving ? "Kassaga o'tish, mashinaga o'tirish va tushish" : "Kassaga o'tish"],
  [['V'], "Ko'rinishni almashtirish"],
  [['Esc'], 'Oynani yopish']
];
const CAR_KEYS: Array<[keys: string[], what: string]> = [
  [['W', 'S'], 'Gaz va tormoz, orqaga yurish'],
  [['A', 'D'], 'Rul'],
  [['Space'], "Qo'l tormozi (Drift)"],
  [['Q', 'E', 'X'], 'Burilish / avariyka chiroqlari'],
  [['L'], 'Faralar'],
  [['H'], 'Signal']
];
const TOUCH: Array<[what: string, how: string]> = [
  ['Yurish, haydash', 'Chapdagi doirani suring'],
  ['Qarash', 'Ekranni barmoq bilan suring'],
  ['Olish', 'Mahsulot ustiga bosing'],
  ['Sakrash, signal', "O'ngdagi dumaloq tugma"]
];

const KeyList: React.FC<{ list: typeof KEYS }> = ({ list }) => (
  <dl className="set-keys">
    {list.map(([keys, what]) => (
      <div key={what}>
        <dt>
          {keys.map((k) => (
            <Key key={k}>{k}</Key>
          ))}
        </dt>
        <dd>{what}</dd>
      </div>
    ))}
  </dl>
);

/** Settings, the list of keys and a few words about the shop */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({ quality, onQuality, touchEnabled, onToggleTouch, muted, onToggleMute, onClose }) => {
  const s = useSettings();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => before?.focus?.();
  }, []);

  return (
    <div
      className="modal-backdrop"
      id="settings-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="set-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="drawer-header">
          <h2 id="settings-title">Sozlamalar</h2>
          <button ref={close} type="button" className="close-btn" id="settings-close-btn" aria-label="Yopish" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="set-body">
          <section className="set-form">
            <Choice label="Ko'rinish" value={s.view} options={Object.entries(VIEW_NAMES) as Array<[View, string]>} onChange={(view) => change({ view })} />
            <Choice
              label="Kun vaqti"
              value={s.timeMode}
              options={Object.entries(TIME_MODE_NAMES) as Array<[TimeMode, string]>}
              onChange={(timeMode) => change({ timeMode })}
            />
            <Switch id="set-snow" label="Qor" on={s.snow} onChange={() => change({ snow: !s.snow })} />
            <Slider
              id="set-volume"
              label="Ovoz"
              value={muted ? 0 : s.volume}
              min={LIMITS.volume[0]}
              max={LIMITS.volume[1]}
              step={5}
              text={muted || s.volume === 0 ? "O'chiq" : `${s.volume}%`}
              onChange={(volume) => {
                change({ volume });
                if (muted) onToggleMute();
              }}
            />
            <Slider
              id="set-sensitivity"
              label="Burilish sezgirligi"
              value={s.sensitivity}
              min={LIMITS.sensitivity[0]}
              max={LIMITS.sensitivity[1]}
              step={0.1}
              text={`${Math.round(s.sensitivity * 100)}%`}
              onChange={(sensitivity) => change({ sensitivity })}
            />
            <Slider
              id="set-brightness"
              label="Yorug'lik"
              value={s.brightness}
              min={LIMITS.brightness[0]}
              max={LIMITS.brightness[1]}
              step={0.05}
              text={`${Math.round(s.brightness * 100)}%`}
              onChange={(brightness) => change({ brightness })}
            />
            <Choice
              label="Grafika sifati"
              value={quality}
              options={[
                ['low', 'Past'],
                ['high', 'Yuqori']
              ]}
              onChange={onQuality}
            />
            <Switch id="set-touch" label="Sensorli boshqaruv" on={touchEnabled} onChange={onToggleTouch} />
            <button type="button" className="text-btn set-reset" id="set-reset-btn" onClick={resetSettings}>
              Asl holiga qaytarish
            </button>
          </section>
          <section className="set-help">
            <h3>Boshqaruv</h3>
            {touchEnabled ? (
              <dl className="set-keys is-touch">
                {TOUCH.map(([what, how]) => (
                  <div key={what}>
                    <dt>{what}</dt>
                    <dd>{how}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <>
                <KeyList list={KEYS} />
                {EXTRAS.driving && (
                  <>
                    <h3>Mashinada</h3>
                    <KeyList list={CAR_KEYS} />
                  </>
                )}
              </>
            )}
            <h3>Do&apos;kon haqida</h3>
            <p>
              OKA GO&apos;SHT uch o&apos;lchamli onlayn do&apos;koni: javonlar orasida yurib, mahsulotni savatga solasiz va kassada to&apos;laysiz. Har kuni{' '}
              {clock(WORK_HOURS.open)} dan {clock(WORK_HOURS.close)} gacha ishlaymiz.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
