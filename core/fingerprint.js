// Fingerprint of a text: a short, stable hash used to notice that a source text changed
// after a translation or a recording was made from it. Runs unchanged in the browser and in Node (tools/).
// cyrb53 (public domain, by bryc), printed as 14 hex digits.

/** Whitespace is normalised first, so re-wrapping a JSON file does not make everything stale. */
export function fingerprint(text) {
  const s = String(text).normalize('NFC').replace(/\s+/g, ' ').trim();
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

/**
 * Flattens a content object into { "a.b.c": "text" }. Arrays are indexed ("options.0").
 * This is the key space that translations, fingerprints and checks all share.
 */
export function flatten(obj, prefix = '', out = {}) {
  if (typeof obj === 'string') { out[prefix] = obj; return out; }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}

/** The exact text a recording of a step speaks; the audio tool and the page must agree on it. */
export function spokenStepText(step) {
  return `${step.title}. ${step.say || step.text}`;
}
