// Simple, thin stroke icons (24×24 grid, currentColor). Built with createElementNS, no innerHTML.
const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  search: [['circle', { cx: 11, cy: 11, r: 6.5 }], ['path', { d: 'M20 20l-4.2-4.2' }]],
  settings: [['path', { d: 'M4 8h9M17 8h3M4 16h3M11 16h9' }], ['circle', { cx: 15, cy: 8, r: 2 }], ['circle', { cx: 9, cy: 16, r: 2 }]],
  shield: [['path', { d: 'M12 21s7-3.5 7-9V5.5L12 3 5 5.5V12c0 5.5 7 9 7 9z' }]],
  shieldCheck: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M8.5 12.2l2.3 2.3 4.7-4.8' }]],
  shieldAlert: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7.5v5.5M12 16.5h.01' }]],
  alert: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7.5v5.5M12 16.5h.01' }]],
  info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5.5M12 7.5h.01' }]],
  book: [['path', { d: 'M5 4h10a4 4 0 014 4v12H9a4 4 0 01-4-4z' }]],
  lock: [['rect', { x: 5, y: 11, width: 14, height: 9, rx: 2 }], ['path', { d: 'M8.5 11V8a3.5 3.5 0 017 0v3' }]],
  network: [['path', { d: 'M5 19V11M12 19V5M19 19v-5' }]],
  download: [['path', { d: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14' }]],
  braces: [['path', { d: 'M9 4H8a2 2 0 00-2 2v4l-2 2 2 2v4a2 2 0 002 2h1M15 4h1a2 2 0 012 2v4l2 2-2 2v4a2 2 0 01-2 2h-1' }]],
  link: [['path', { d: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1' }]],
  copy: [['rect', { x: 8, y: 8, width: 12, height: 12, rx: 2 }], ['path', { d: 'M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2' }]],
  check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
  chevron: [['path', { d: 'M7 10l5 5 5-5' }]],
  external: [['path', { d: 'M9 6h9v9M18 6L6 18' }]],
  x: [['path', { d: 'M17 7L7 17M7 7l10 10' }]],
  arrowRight: [['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
  file: [['path', { d: 'M7 3h7l5 5v13H7a2 2 0 01-2-2V5a2 2 0 012-2z' }], ['path', { d: 'M14 3v5h5' }]],
  refresh: [['path', { d: 'M20 12a8 8 0 11-2.3-5.6L20 8.5M20 4v4.5h-4.5' }]]
};

export function icon(name, size = 16, extraClass = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', ('icon ' + extraClass).trim());
  for (const [tag, attrs] of ICONS[name] || []) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  }
  return svg;
}
