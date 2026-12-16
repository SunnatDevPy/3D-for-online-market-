/** When the shop is open, in minutes after midnight. Change these two numbers to change the hours everywhere. */
export const WORK_HOURS = { open: 8 * 60, close: 22 * 60 };
const ZONE = 'Asia/Tashkent';

export const clock = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Minutes since midnight in Tashkent, wherever the shopper is */
export function shopMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return n('hour') * 60 + n('minute');
}

export interface ShopStatus {
  open: boolean;
  from: string;
  to: string;
  /** e.g. "22:00 gacha ochiq" or "Ertaga 08:00 da ochiladi" */
  note: string;
}

export function statusAt(minutes: number): ShopStatus {
  const { open, close } = WORK_HOURS;
  const isOpen = minutes >= open && minutes < close;
  return {
    open: isOpen,
    from: clock(open),
    to: clock(close),
    note: isOpen ? `${clock(close)} gacha ochiq` : `${minutes < open ? 'Bugun' : 'Ertaga'} ${clock(open)} da ochiladi`
  };
}

/**
 * The address can fix the time for a demonstration: ?soat=23:30 shows the shop at that hour,
 * ?ochiq keeps it open. Automated tests (?test) also see an open shop unless they ask for an hour.
 */
export function shopStatus(search = window.location.search, now = new Date()): ShopStatus {
  const q = new URLSearchParams(search);
  const at = /^(\d{1,2}):(\d{2})$/.exec(q.get('soat') ?? '');
  if (at) return statusAt((Number(at[1]) % 24) * 60 + (Number(at[2]) % 60));
  if (q.has('ochiq') || q.has('test')) return statusAt(WORK_HOURS.open);
  return statusAt(shopMinutes(now));
}
