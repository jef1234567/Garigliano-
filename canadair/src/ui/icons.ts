// Icônes en SVG (aucun fichier à charger).

export const ICONS = {
  pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5v2H6v3H4zm11-5h5v5h-2V6h-3V4zM4 15h2v3h3v2H4v-5zm14 3v-3h2v5h-5v-2h3z"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4V9zm12.5 3a4 4 0 0 0-2-3.46v6.92A4 4 0 0 0 16.5 12zm-2-7.7v2.1a7 7 0 0 1 0 11.2v2.1a9 9 0 0 0 0-15.4z"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4V9zm12.3.3 1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1-2.1-2.1z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15.5 4.5 8 12l7.5 7.5 1.6-1.6L11.2 12l5.9-5.9z"/></svg>',
  retry: '<svg viewBox="0 0 24 24"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path fill="#3fb2ff" stroke="#fff" stroke-width="1.2" d="M12 2.5C12 2.5 5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z"/><ellipse cx="9.3" cy="14.5" rx="1.6" ry="2.4" fill="#d8f2ff"/></svg>',
  star: '<svg class="star" viewBox="0 0 24 24"><path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.87l-5.5 2.88 1.05-6.12L3.1 9.3l6.15-.9z"/></svg>',
  windsock: '<svg viewBox="0 0 52 28"><rect x="1" y="2" width="3" height="25" rx="1.2" fill="#ddd"/><path d="M4 4 L48 9 L48 19 L4 24 Z" fill="#d8342c"/><path d="M15 5.3 L26 6.5 L26 21.5 L15 22.7 Z M37 7.8 L48 9 L48 19 L37 20.2 Z" fill="#fff"/></svg>',
};

/** Rangée d'étoiles (pleines jusqu'à `count`). */
export function starsHtml(count: number, total = 3): string {
  return Array.from({ length: total }, (_, i) => ICONS.star.replace('class="star"', `class="star${i < count ? ' on' : ''}"`)).join('');
}
