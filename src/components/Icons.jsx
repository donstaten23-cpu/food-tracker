// Small stroke icons for the bottom bar and More page (no icon library needed).
const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export const HomeIcon = () => (
  <svg {...base}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
    <path d="M10 19.5v-5h4v5" />
  </svg>
)

export const DiaryIcon = () => (
  <svg {...base}>
    <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
    <path d="M9 8.5h6M9 12h6M9 15.5h4" />
  </svg>
)

export const FoodsIcon = () => (
  <svg {...base}>
    <path d="M12 7.5c-1.2-1.4-3-2-4.7-1.4C5 6.9 4 9.4 4.6 12.2c.7 3.3 2.7 6.3 4.7 6.3.9 0 1.5-.5 2.7-.5s1.8.5 2.7.5c2 0 4-3 4.7-6.3.6-2.8-.4-5.3-2.7-6.1-1.7-.6-3.5 0-4.7 1.4Z" />
    <path d="M12 7.5c0-1.7.8-3 2.3-3.7" />
  </svg>
)

export const MoreIcon = () => (
  <svg {...base}>
    <circle cx="5.5" cy="12" r="1.3" fill="currentColor" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.3" fill="currentColor" />
  </svg>
)

export const PlusIcon = () => (
  <svg {...base} strokeWidth={2.6} width={28} height={28}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const BackIcon = () => (
  <svg {...base}>
    <path d="M15 5 8 12l7 7" />
  </svg>
)
