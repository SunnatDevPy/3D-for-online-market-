import { useSyncExternalStore } from 'react';

const KEY = 'oka_favorites_v1';
let favSet = new Set<string>();
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(raw)) {
      favSet = new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64).slice(0, 120));
    }
  } catch {
    favSet = new Set();
  }
}

let snapshot: ReadonlySet<string> = new Set(favSet);

function emit(): void {
  snapshot = new Set(favSet);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(KEY, JSON.stringify([...favSet]));
    } catch {
      // private window
    }
  }
  for (const fn of listeners) fn();
}

export function toggleFavorite(productId: string): boolean {
  let added = false;
  if (favSet.has(productId)) {
    favSet.delete(productId);
  } else {
    favSet.add(productId);
    added = true;
  }
  emit();
  return added;
}

export function isFavorite(productId: string): boolean {
  return favSet.has(productId);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useFavorites(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => snapshot);
}
