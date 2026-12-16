import React from 'react';

/** Line icons of one family: 24 x 24, the same stroke everywhere. */
const PATHS = {
  cart: 'M2.5 4h2.4l2.5 11.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.2L21 8H6M9.5 20.5h.01M17 20.5h.01',
  sound: 'M4 9.5v5h3.2L12 18.5v-13L7.2 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  mute: 'M4 9.5v5h3.2L12 18.5v-13L7.2 9.5ZM16 9.8l4.6 4.6M20.6 9.8 16 14.4',
  sparkle: 'M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9ZM18.5 16v4M16.5 18h4',
  bolt: 'M13 3 5.5 13.5H11L10 21l8-11h-5.5Z',
  touch: 'M9 11V5.2a1.7 1.7 0 0 1 3.4 0V10l4.8 1.1a2 2 0 0 1 1.5 2.3l-.7 4.1A3.6 3.6 0 0 1 14.5 20.5h-2.7a3.6 3.6 0 0 1-2.8-1.4L5.3 14.3a1.5 1.5 0 0 1 2.3-1.9L9 13.8Z',
  arrow: 'M12 3.5 19 20l-7-4-7 4Z',
  car: 'M4 16v-3.5l2-5A2 2 0 0 1 7.900 6h8.200A2 2 0 0 1 18 7.500l2 5V16M4 12.500h16M4 16h16v2.500h-2.500V16M6.500 16v2.500H4V16',
  horn: 'M4 10v4h3l6 4V6l-6 4zM16.500 9.500a4 4 0 0 1 0 5M19 7a7.500 7.500 0 0 1 0 10',
  exit: 'M10 4H5v16h5M9 12h11M16 8l4 4-4 4',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400',
  jump: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14',
  pin: 'M12 21c4.2-4.6 6.5-8.1 6.5-11a6.5 6.5 0 0 0-13 0c0 2.9 2.3 6.4 6.5 11ZM12 12.3a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z',
  door: 'M5 3.5h14v17H5ZM12 3.5v17M9.5 11v3M14.5 11v3',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  card: 'M3.5 6h17a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM2.5 10h19M6 14.5h4',
  qr: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2.5v2.5H14ZM20 14v2.5M17.5 20H20M14 20h.01M20 20h.01',
  cash: 'M3 7h18v10H3ZM12 14.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM6 12h.01M18 12h.01',
  check: 'M5 12.5 10 17.5 19.5 7',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.8h.01',
  warn: 'M12 4 21 19.5H3ZM12 10v4.5M12 17h.01',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35',
  chat: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H9.5L5 20v-4A2.5 2.5 0 0 1 4 13.5Z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  fuel: 'M4 20V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v14M3 20h13M7 8h5v4H7ZM15 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0v-5.5l-2.5-2.5'
} as const;

export type IconName = keyof typeof PATHS;

export const Icon: React.FC<{ name: IconName; size?: number; fill?: boolean }> = ({ name, size = 20, fill }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d={PATHS[name]}
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** The oval from the aprons and the awning */
export const OkaLogo: React.FC<{ height?: number }> = ({ height = 28 }) => (
  <svg className="oka-logo" height={height} width={(height * 72) / 40} viewBox="0 0 72 40" role="img" aria-label="OKA">
    <ellipse cx="36" cy="20" rx="34.5" ry="18.5" fill="currentColor" />
    <ellipse cx="36" cy="20" rx="31" ry="15" fill="none" stroke="#fff" strokeWidth="1.6" />
    <text x="36" y="27" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff" letterSpacing="1">
      OKA
    </text>
  </svg>
);
