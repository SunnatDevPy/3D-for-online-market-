import { useSyncExternalStore } from 'react';
import { isWinter } from './season';

export const VIEWS = ['koz', 'yelka', 'uzoq'] as const;
/** From the eyes, over the shoulder, from farther away */
export type View = (typeof VIEWS)[number];

export interface Settings {
  view: View;
  /** Snow in the street; until the shopper chooses, the calendar decides */
  snow: boolean;
  /** 0 to 100 */
  volume: number;
  /** How fast the picture turns: 1 is usual */
  sensitivity: number;
  /** 1 is usual */
  brightness: number;
}

const KEY = 'sozlama';
const USUAL = { view: 'koz' as View, volume: 80, sensitivity: 1, brightness: 1 };
export const LIMITS = { volume: [0, 100], sensitivity: [0.4, 2], brightness: [0.7, 1.4] } as const;

/** What was stored, without anything that makes no sense */
export function readSettings(stored: unknown, winter: boolean): Settings {
  const o = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const number = (key: keyof typeof LIMITS) => {
    const v = o[key];
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], v)) : USUAL[key];
  };
  return {
    view: VIEWS.includes(o.view as View) ? (o.view as View) : USUAL.view,
    snow: typeof o.snow === 'boolean' ? o.snow : winter,
    volume: number('volume'),
    sensitivity: number('sensitivity'),
    brightness: number('brightness')
  };
}

const inBrowser = typeof window !== 'undefined';
const winter = inBrowser && isWinter(window.location.search, new Date());
/** Only what the shopper has changed is stored, so that snow comes and goes with the seasons */
let chosen: Partial<Settings> = {};
if (inBrowser) {
  try {
    chosen = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
  } catch {
    chosen = {};
  }
  if (new URLSearchParams(window.location.search).has('fasl')) delete chosen.snow;
}
let now = readSettings(chosen, winter);
const listeners = new Set<() => void>();

function publish(): void {
  now = readSettings(chosen, winter);
  if (inBrowser) {
    try {
      localStorage.setItem(KEY, JSON.stringify(chosen));
    } catch {
      // private window: the choice lives as long as the page
    }
  }
  for (const fn of listeners) fn();
}

export const settings = (): Settings => now;

export function change(part: Partial<Settings>): void {
  chosen = { ...chosen, ...part };
  publish();
}

export function resetSettings(): void {
  chosen = {};
  publish();
}

export function nextView(): View {
  const view = VIEWS[(VIEWS.indexOf(now.view) + 1) % VIEWS.length];
  change({ view });
  return view;
}

export function onSettings(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const useSettings = (): Settings => useSyncExternalStore(onSettings, settings);
