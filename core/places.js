// A level may tell its story in several separate places (an island and outer space; a model, a garden and a map).
// Each place is a group in the scene; exactly one is visible at a time, and changing place is a cut.

/**
 * const places = placeSwitcher(L);  places.add('garden', group);  places.show('garden', () => { …set the complete state… });
 * show() runs fn at once when the place is already shown (so changes animate) and behind a cut when the place changes.
 */
export function placeSwitcher(L) {
  const groups = {};
  let current = null;
  return {
    add(name, group) { groups[name] = group; group.visible = false; return group; },
    get current() { return current; },
    show(name, fn) {
      if (!groups[name]) throw new Error(`unknown place "${name}"`);
      const swap = () => { current = name; for (const [k, g] of Object.entries(groups)) g.visible = k === name; fn && fn(); };
      if (current === null || current === name) swap(); else L.cut(swap);
    },
  };
}
