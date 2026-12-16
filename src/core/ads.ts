import { clock, WORK_HOURS } from './workHours';

/** What is written on the boards in the street. Change the texts here; the boards stand in blender/city.py. */
export type BoardId = 'katta' | 'yol' | 'burchak' | 'devor' | 'bekat' | 'bog' | 'muzqaymoq' | 'furgon';

export interface Ad {
  title: string;
  text?: string;
  background: string;
  color: string;
  /** Colour of the second line */
  accent?: string;
  /** Nobody has taken this board yet */
  free?: boolean;
}

export const ADS: Record<BoardId, Ad> = {
  katta: { title: 'REKLAMA JOYI', text: "Do'koningizni shu yerda ko'rsating", background: '#f6c431', color: '#1b1d21', accent: '#1b1d21', free: true },
  yol: { title: "BU JOY BO'SH", text: "Reklamangizni yo'l bo'yiga qo'ying", background: '#1f7a52', color: '#ffffff', accent: '#ffe08a', free: true },
  burchak: { title: "DO'KONINGIZ HAM 3D BO'LSIN", text: 'Mijoz telefonida ichiga kirib tanlaydi', background: '#16407a', color: '#ffffff', accent: '#ffd45a', free: true },
  devor: { title: "OKA GO'SHT", text: "Go'sht, kolbasa, qazi, sirlar", background: '#b5161d', color: '#ffffff', accent: '#ffe3a1' },
  bekat: { title: "OKA GO'SHT", text: `Har kuni ${clock(WORK_HOURS.open)} – ${clock(WORK_HOURS.close)}`, background: '#b5161d', color: '#ffffff', accent: '#ffe3a1' },
  bog: { title: "BOG'", background: '#2f7a40', color: '#ffffff' },
  muzqaymoq: { title: 'MUZQAYMOQ', background: '#2763b4', color: '#ffffff' },
  furgon: { title: "OKA GO'SHT", text: "Go'sht, kolbasa, qazi, sirlar", background: '#b5161d', color: '#ffffff', accent: '#ffe3a1' }
};
