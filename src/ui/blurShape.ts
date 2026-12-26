// The see-through part of the desktop window, for KDE's blur on Wayland (desktop/native/ea-blur.c): all of it but
// what lies outside the rounded corners of the title bar, which the desktop's blur would otherwise fill.

/** What the title bar is: its place in the window, and the radii of its top corners (left, right). */
export interface TopBar {
  left: number;
  right: number;
  top: number;
  radii: [number, number];
}

/** [width, height, x, y, w, h, x, y, w, h, …] in whole pixels of a window `w` × `h`. */
export function blurShape(w: number, h: number, bar: TopBar | null): number[] {
  const out = [w, h];
  const add = (x: number, y: number, r: number, b: number) => {
    if (r > x && b > y) out.push(x, y, r - x, b - y);
  };
  const [a, b] = bar ? bar.radii.map((r) => Math.min(24, Math.max(0, Math.round(r)))) : [0, 0];
  const tall = Math.max(a, b);
  if (!bar || !tall || bar.top > 0.5) {
    add(0, 0, w, h);
    return out;
  }
  const left = Math.max(0, Math.round(bar.left)), right = Math.min(w, Math.round(bar.right));
  // how far a corner of radius r is cut into at row y
  const cut = (r: number, y: number) => (y >= r ? 0 : Math.round(r - Math.sqrt(r * r - (r - y - 0.5) ** 2)));
  for (let y = 0, from = 0; y < tall; y = from) {
    const l = cut(a, y), r = cut(b, y);
    while (from < tall && cut(a, from) === l && cut(b, from) === r) from++;
    add(left + l, y, right - r, from);
  }
  // beside the bar (the page's scroll bar), and all that is below the corners
  add(0, 0, left, tall);
  add(right, 0, w, tall);
  add(0, tall, w, h);
  return out;
}

/** The title bar as the page has it now: the first thing along the top edge with rounded corners. */
export function topBar(doc: Document): TopBar | null {
  const el = doc.elementsFromPoint(doc.documentElement.clientWidth / 2, 1).find((e) => {
    const s = getComputedStyle(e);
    return parseFloat(s.borderTopLeftRadius) > 0 || parseFloat(s.borderTopRightRadius) > 0;
  });
  if (!el) return null;
  const box = el.getBoundingClientRect(), s = getComputedStyle(el);
  if (box.width < doc.documentElement.clientWidth * 0.9) return null;
  return { left: box.left, right: box.right, top: box.top, radii: [parseFloat(s.borderTopLeftRadius) || 0, parseFloat(s.borderTopRightRadius) || 0] };
}
