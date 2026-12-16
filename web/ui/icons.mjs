// 手绘 24 × 24 线性图标。只接受此表中的静态路径。
const paths = {
  folder: 'M3 18V6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v1M3 18l1.8-6.5A2 2 0 0 1 6.7 10H21a1 1 0 0 1 1 1.3l-2 7.3A2 2 0 0 1 18 20H5a2 2 0 0 1-2-2Z',
  undo: 'M9 6 4 11l5 5M4 11h10a6 6 0 0 1 6 6v1',
  redo: 'm15 6 5 5-5 5m5-5H10a6 6 0 0 0-6 6v1',
  image: 'M5 3.5h14A1.5 1.5 0 0 1 20.5 5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5ZM4 18l5-5 3.2 3.2L17.5 11l3 3M10 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  upload: 'M12 16V3M7 8l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  save: 'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6',
  down: 'm6 9 6 6 6-6',
  check: 'm5 12 4.5 4.5L19 7',
  chart: 'M4 19V5m0 14h16M8 15v-4m5 4V5m5 10V8',
  keyboard: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8',
  layers: 'm12 3 10 5-10 5L2 8zM2.5 12l9.5 5 9.5-5M2.5 16 12 21l9.5-5',
  sparkle: 'M10 4c.8 6.2 2.8 8.2 9 9-6.2.8-8.2 2.8-9 9-.8-6.2-2.8-8.2-9-9 6.2-.8 8.2-2.8 9-9Zm8-2v6m-3-3h6m-1 12v4m-2-2h4',
  split: 'M12 2v20M8 5H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M16 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4',
  expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  collapse: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  drag: 'm8 7-5 5 5 5m8-10 5 5-5 5',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  fit: 'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M7 8h10v8H7z',
  pixels: 'M3 3h7v7H3zM14 4h6v6h-6zM3 14h7v7H3zM14 14h7v7h-7z',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 1.5 7',
  palette: 'M13 3a9.5 9.5 0 1 0 0 19c2 0 2-2 1-3.5s0-3 2-3h2c2.4 0 4-1.5 4-4C22 6.5 18 3 13 3ZM7.5 12h.4m2-4.6h.5m4.6 0h.5m2.3 3.8h.4',
  pipette: 'm10 7 7 7m-2-2-8 8-4 1 1-4 8-8m0 0 5-5a2 2 0 0 1 3 3l-5 5',
  sliders: 'M3 6h3m5 0h10M3 12h10m5 0h3M3 18h5m5 0h8M11 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m-5 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  cloud: 'M7 18H6a4 4 0 1 1 0-8 6 6 0 0 1 12-.5A4.5 4.5 0 0 1 18 18h-1m-8-2 2 2 4-5',
  size: 'M4 7V4h3m10 0h3v3M4 17v3h3m10 0h3v-3M4 11v2m16-2v2M11 4h2m-2 16h2',
  timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m4 6 2-2m-8 8 3-4',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  close: 'M6 6l12 12M6 18 18 6',
  trash: 'M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7',
  github: 'M9 21.5v-3.7c0-.9.2-1.4.6-1.9-3-.4-6.1-1.4-6.1-6A4.8 4.8 0 0 1 5 6.4a4.5 4.5 0 0 1 0-3.5c1.9-.1 3.4 1 4 1.3a13 13 0 0 1 6 0c.7-.4 2.1-1.4 4-1.3.5 1.1.4 2.7 0 3.5a4.8 4.8 0 0 1 1.5 3.5c0 4.6-3.1 5.6-6.1 6 .4.5.6 1.1.6 1.9v3.7M9 19c-3.4 1.3-4.3-1.6-4.8-2.2-.3-.4-.8-.8-1.3-1'
}

export function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>'
}

export function loadIcons() {
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
}
