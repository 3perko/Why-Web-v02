// Small DOM helpers and the interface icons (inline SVG, drawn in the current text colour).

/** el('button.primary', { type: 'button', onclick }, child, 'text', …) */
export function el(spec, attrs, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { children.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

const PATHS = {
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke-linejoin="round"/>',
  pause: '<path d="M7 5v14M17 5v14" stroke-width="3.2"/>',
  speaker: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4z" fill="currentColor" stroke-linejoin="round"/><path d="M16 8.5a5 5 0 010 7M18.8 5.8a9 9 0 010 12.4"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500V19.500"/>',
  more: '<path d="M6 9l6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.800v2.400M12 18.800v2.400M2.800 12h2.400M18.800 12h2.400M5.500 5.500l1.700 1.700M16.800 16.800l1.700 1.700M5.500 18.500l1.700-1.700M16.800 7.200l1.700-1.700"/>',
  tag: '<path d="M4 4h7.500l8.500 8.500-7.500 7.500L4 11.500z"/><circle cx="8.300" cy="8.300" r="1.300" fill="currentColor"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  cross: '<path d="M7 7l10 10M17 7L7 17"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z" fill="currentColor" stroke-linejoin="round"/>',
  home: '<path d="M4 11.500L12 4.500l8 7M6.500 10v9h11v-9"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  retry: '<path d="M5 12a7 7 0 1 0 2.200-5.100M5 4.500v4h4"/>',
  hand: '<path d="M9 11.500V5.300a1.500 1.500 0 013 0V10m0-1.200a1.500 1.500 0 013 0V11m0-.700a1.500 1.500 0 013 0v4.200c0 3.300-2.400 6-5.700 6-2.500 0-3.900-1-5.200-3.100L4.500 13.200a1.500 1.500 0 012.600-1.500L9 14"/>',
};

/** An icon as an SVG string; decorative, so hidden from screen readers. */
export const icon = (name, size = 20) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;

let marks = 0;
/** The portal's mark: a sun-coloured disc with a question mark, half in shadow like a planet. */
export const brandMark = (size = 34, id = `bm-c${++marks}`) => `<svg class="brand-mark" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
  <defs><clipPath id="${id}"><circle cx="20" cy="20" r="17"/></clipPath></defs>
  <circle cx="20" cy="20" r="17" fill="#ffb627"/>
  <path d="M20 3a17 17 0 010 34a26 26 0 000-34z" fill="#e8870f" clip-path="url(#${id})" opacity=".55"/>
  <path d="M14.800 15.600c.300-3 2.500-4.900 5.500-4.900 3.100 0 5.300 1.900 5.300 4.600 0 2.100-1.100 3.300-2.700 4.400-1.300.900-1.800 1.600-1.800 3.100" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round"/>
  <circle cx="21" cy="28.700" r="2.200" fill="#fff"/>
</svg>`;
