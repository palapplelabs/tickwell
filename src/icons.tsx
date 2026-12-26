const PATHS = {
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  flag: 'M6 21V4h12l-3 4.5L18 13H6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  stack: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  done: 'M4 4h16v16H4zM8 12l3 3 5-6',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l2 3h4l2-3h5',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.5M4 12h.5M4 18h.5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  plus: 'M12 5v14M5 12h14',
  folder: 'M3 6h6l2 3h10v10H3z',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L21 21',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
  repeat: 'M5 11V9a3 3 0 013-3h11M16 3l3 3-3 3M19 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.5',
  clip: 'M19 11l-7.5 7.5a4.5 4.5 0 01-6.4-6.4L13 4.3a3 3 0 014.2 4.2L9.5 16.2a1.5 1.5 0 01-2.1-2.1L14 7.5',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  more: 'M5 12h.5M11.75 12h.5M18.5 12h.5',
  sort: 'M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4',
  bulb: 'M12 3a6 6 0 00-3.5 11v3h7v-3A6 6 0 0012 3zM9.5 21h5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  edit: 'M4 20h4L20 8l-4-4L4 16z',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  theme: 'M12 3a9 9 0 100 18c2 0 1-3 3-3h3c2 0 3-2 3-4C21 7 17 3 12 3zM7.5 11h.5M11 7h.5M16 9h.5',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, filled = false }: { name: IconName; size?: number; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
