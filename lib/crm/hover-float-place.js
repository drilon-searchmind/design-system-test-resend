/**
 * Shared placement for hover float panels (calc explain, KPI trends, metric history).
 * Keeps concurrent panels from stacking on the same screen rect.
 */

const GAP = 8;
const EDGE = 12;

/** @typedef {{ id: string; top: number; left: number; width: number; height: number }} FloatRect */

/** @type {Map<string, FloatRect>} */
const active = new Map();

/** @param {FloatRect} a @param {FloatRect} b */
function overlaps(a, b) {
  return !(
    a.left + a.width + GAP <= b.left ||
    b.left + b.width + GAP <= a.left ||
    a.top + a.height + GAP <= b.top ||
    b.top + b.height + GAP <= a.top
  );
}

/** @param {number} left @param {number} width */
function clampLeft(left, width) {
  return Math.min(Math.max(EDGE, left), Math.max(EDGE, window.innerWidth - width - EDGE));
}

/** @param {number} top @param {number} height */
function clampTop(top, height) {
  return Math.min(Math.max(EDGE, top), Math.max(EDGE, window.innerHeight - height - EDGE));
}

/**
 * @param {{
 *   id: string;
 *   anchorRect: DOMRect | { top: number; bottom: number; left: number; right: number; width: number; height: number };
 *   width: number;
 *   height: number;
 *   prefer?: 'below' | 'above' | 'end';
 * }} opts
 * @returns {{ top: number; left: number }}
 */
export function placeHoverFloat({ id, anchorRect, width, height, prefer = "below" }) {
  const centerLeft = clampLeft(anchorRect.left + anchorRect.width / 2 - width / 2, width);
  const endLeft = clampLeft(anchorRect.right + GAP, width);
  const startLeft = clampLeft(anchorRect.left - width - GAP, width);

  /** @type {{ top: number; left: number }[]} */
  const candidates = [];

  if (prefer === "end") {
    candidates.push(
      { top: clampTop(anchorRect.top, height), left: endLeft },
      { top: clampTop(anchorRect.bottom + GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.top - height - GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.top, height), left: startLeft },
    );
  } else if (prefer === "above") {
    candidates.push(
      { top: clampTop(anchorRect.top - height - GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.bottom + GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.top, height), left: endLeft },
      { top: clampTop(anchorRect.top, height), left: startLeft },
    );
  } else {
    candidates.push(
      { top: clampTop(anchorRect.bottom + GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.top - height - GAP, height), left: centerLeft },
      { top: clampTop(anchorRect.top, height), left: endLeft },
      { top: clampTop(anchorRect.top, height), left: startLeft },
    );
  }

  // After preferred sides, stack below / above any already-open panels from the same hover.
  const others = [...active.values()].filter((o) => o.id !== id);
  for (const other of others) {
    candidates.push(
      { top: clampTop(other.top + other.height + GAP, height), left: clampLeft(other.left, width) },
      { top: clampTop(other.top - height - GAP, height), left: clampLeft(other.left, width) },
      { top: clampTop(other.top, height), left: clampLeft(other.left + other.width + GAP, width) },
      { top: clampTop(other.top, height), left: clampLeft(other.left - width - GAP, width) },
    );
  }

  let best = candidates[0] ?? { top: EDGE, left: EDGE };
  for (const c of candidates) {
    const rect = { id, top: c.top, left: c.left, width, height };
    const hit = others.some((o) => overlaps(rect, o));
    if (!hit) {
      best = c;
      break;
    }
  }

  // Final nudge: if still overlapping, keep pushing below the lowest colliding panel.
  let rect = { id, top: best.top, left: best.left, width, height };
  for (let i = 0; i < 6; i++) {
    const hit = others.find((o) => overlaps(rect, o));
    if (!hit) break;
    rect.top = clampTop(hit.top + hit.height + GAP, height);
    rect.left = clampLeft(hit.left, width);
  }

  active.set(id, rect);
  return { top: rect.top, left: rect.left };
}

/** @param {string} id */
export function releaseHoverFloat(id) {
  active.delete(id);
}

/**
 * Update registered size after the panel mounts (real height may differ from estimate).
 * @param {string} id
 * @param {{ width?: number; height?: number }} size
 */
export function updateHoverFloatSize(id, size) {
  const cur = active.get(id);
  if (!cur) return;
  active.set(id, {
    ...cur,
    width: size.width ?? cur.width,
    height: size.height ?? cur.height,
  });
}
