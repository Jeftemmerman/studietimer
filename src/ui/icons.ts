const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const PATHS = {
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause:
    '<rect x="6.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.2" fill="currentColor"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.2" fill="currentColor"/>',
  skip: '<path d="M5.5 5.5v13l9-6.5z" fill="currentColor"/><rect x="15.5" y="5.5" width="3" height="13" rx="1.2" fill="currentColor"/>',
  expand: `<path d="M14 4h6v6M10 20H4v-6M20 4l-6 6M4 20l6-6" ${stroke}/>`,
  compact: `<path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6" ${stroke}/>`,
  minus: `<path d="M6 12h12" ${stroke}/>`,
  close: `<path d="M7 7l10 10M17 7L7 17" ${stroke}/>`,
};

export type IconName = keyof typeof PATHS;

export const icon = (name: IconName) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
