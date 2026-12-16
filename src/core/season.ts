/** Months with snow in the street, 1 is January. Change them here; the calendar of Tashkent counts. */
const SNOW_MONTHS = [12, 1, 2];

/** ?fasl=qish and ?fasl=yoz in the address show winter or summer at any time of the year */
export function isWinter(search: string, now: Date): boolean {
  const asked = new URLSearchParams(search).get('fasl');
  if (asked) return asked === 'qish';
  return SNOW_MONTHS.includes(Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', month: 'numeric' }).format(now)));
}
