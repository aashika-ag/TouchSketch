/**
 * Geometry planning helpers for tactile lesson outlines, in millimetres with y down.
 *
 * Measurements follow published tactile-graphics guidance (see docs/PRINT.md).
 */
import { labelSymbols, unsupportedChars, type Cell, toBraille } from "./braille.js";
import { centroid, findPartAt, pointInPolygon, yMax } from "./geometry.js";
import type { Lesson, Part, Point } from "./schema.js";

export const MM = {
  LINE: 1.5,          // outline thickness: never thinner than a braille dot
  LEAD: 1.3,          // lead lines are a little thinner than outlines, and short and straight
  LEAD_MIN: 12,       // label-to-part distance: a stub any shorter feels like a stray braille dot
  DOT: 1.5, DOT_GAP: 2.5, CELL: 6, ROW: 10, // standard braille size; braille is never scaled
  CLEAR: 3.2,         // free space between lines and braille (1/8 inch)
  MIN_SIDE: 12.7,     // shapes with a side under 1/2 inch may not be recognised
  MARGIN: 12, SIDE_ROOM: 20, TITLE_ROOM: 17,
} as const;

interface Rect { x: number; y: number; w: number; h: number }
export interface TactileLabel { partId: string; symbol: string; cells: Cell[]; x: number; y: number; lead?: [Point, Point] }
export interface TactilePlan {
  page: { w: number; h: number };
  outlines: { partId: string; points: Point[] }[];
  labels: TactileLabel[];
  symbols: { partId: string; symbol: string; name: string }[];
  /** Things that will be hard to feel. Advice, not errors. */
  warnings: string[];
}

/** Why this lesson can't be printed in braille at all, or null. */
export function printBlocker(l: Pick<Lesson, "title" | "parts">): string | null {
  const bad = unsupportedChars([l.title, ...l.parts.map((p) => p.name)].join(" "));
  return bad.length ? `The printed sheet supports English names only for now. It can't write: ${bad.slice(0, 6).join(" ")}` : null;
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function nearestOnSeg(p: Point, a: Point, b: Point): Point {
  const vx = b[0] - a[0], vy = b[1] - a[1], len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len)) : 0;
  return [a[0] + t * vx, a[1] + t * vy];
}
const side = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crosses = (a: Point, b: Point, c: Point, e: Point) => side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0;
function segSeg(a: Point, b: Point, c: Point, e: Point): number {
  if (crosses(a, b, c, e)) return 0;
  return Math.min(dist(a, nearestOnSeg(a, c, e)), dist(b, nearestOnSeg(b, c, e)), dist(c, nearestOnSeg(c, a, b)), dist(e, nearestOnSeg(e, a, b)));
}
type Seg = [Point, Point];
const edges = (pts: readonly Point[]): Seg[] => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);
const corners = (r: Rect): Point[] => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
const inRect = (p: Point, r: Rect) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h;
const nearestInRect = (p: Point, r: Rect): Point => [Math.max(r.x, Math.min(r.x + r.w, p[0])), Math.max(r.y, Math.min(r.y + r.h, p[1]))];
const rectSeg = (r: Rect, [a, b]: Seg) => (inRect(a, r) || inRect(b, r) ? 0 : Math.min(...edges(corners(r)).map(([c, e]) => segSeg(a, b, c, e))));
const rectRect = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

export function planTactile(lesson: Pick<Lesson, "width" | "height" | "parts">): TactilePlan {
  const ymax = yMax(lesson.width, lesson.height);
  // Whichever way round the paper lets the drawing be bigger.
  const [page, scale] = ([[297, 210], [210, 297]] as const)
    .map(([w, h]) => [{ w, h }, Math.min((w - 2 * MM.MARGIN - 2 * MM.SIDE_ROOM) / 100, (h - 2 * MM.MARGIN - MM.TITLE_ROOM) / ymax)] as const)
    .sort((a, b) => b[1] - a[1])[0];
  const ox = (page.w - 100 * scale) / 2;
  const oy = MM.MARGIN + MM.TITLE_ROOM + (page.h - 2 * MM.MARGIN - MM.TITLE_ROOM - ymax * scale) / 2;
  const parts: Part[] = lesson.parts.map((p) => ({ ...p, points: p.points.map(([x, y]) => [ox + x * scale, oy + y * scale] as Point) }));
  const symbols = labelSymbols(parts.map((p) => p.name));
  const warnings: string[] = [];

  for (const p of parts) {
    const xs = p.points.map((q) => q[0]), ys = p.points.map((q) => q[1]);
    if (Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < MM.MIN_SIDE) {
      warnings.push(`"${p.name}" is too small to recognise by touch. Make it bigger or leave it out.`);
    }
  }
  const partEdges = parts.map((p) => edges(p.points));
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      let gap = Infinity;
      for (const [a, b] of partEdges[i]) for (const [c, e] of partEdges[j]) gap = Math.min(gap, segSeg(a, b, c, e));
      // Under 1 mm the two outlines print as one shared border, which reads fine.
      if (gap > 1 && gap < MM.CLEAR + MM.LINE) warnings.push(`"${parts[i].name}" and "${parts[j].name}" are too close to feel apart. Move them away from each other, or make them share an edge.`);
    }
  }

  const allEdges = partEdges.flat();
  const lineClear = MM.CLEAR + MM.LINE / 2;
  const placed: { rect: Rect; label: TactileLabel }[] = [];
  const leads: Seg[] = [];
  const sizeOf = (cells: Cell[]) => ({ w: (cells.length - 1) * MM.CELL + MM.DOT_GAP + MM.DOT, h: 2 * MM.DOT_GAP + MM.DOT });
  const rectAt = (cx: number, cy: number, s: { w: number; h: number }): Rect => ({ x: cx - s.w / 2, y: cy - s.h / 2, ...s });
  const free = (r: Rect) => allEdges.every((e) => rectSeg(r, e) >= lineClear) && placed.every((o) => rectRect(o.rect, r) >= MM.CLEAR * 1.5) && leads.every((l) => rectSeg(r, l) >= MM.CLEAR);
  const put = (i: number, r: Rect, lead?: Seg) => {
    placed.push({ rect: r, label: { partId: parts[i].id, symbol: symbols[i], cells: toBraille(symbols[i]), x: r.x + MM.DOT / 2, y: r.y + MM.DOT / 2, lead } });
    if (lead) leads.push(lead);
  };

  // 1. Labels go inside their own part wherever they fit, as near its middle as possible.
  const outside: number[] = [];
  parts.forEach((p, i) => {
    const s = sizeOf(toBraille(symbols[i]));
    const [mx, my] = centroid(p.points);
    const xs = p.points.map((q) => q[0]), ys = p.points.map((q) => q[1]);
    let best: Rect | null = null, bestScore = Infinity;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1.5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1.5) {
        const score = Math.hypot(x - mx, y - my);
        if (score >= bestScore || !pointInPolygon(x, y, p.points) || findPartAt(parts, x, y)?.id !== p.id) continue;
        const r = rectAt(x, y, s);
        if (free(r)) { best = r; bestScore = score; }
      }
    }
    if (best) put(i, best); else outside.push(i);
  });

  // 2. The rest sit beside the part with a short lead line that crosses nothing.
  for (const i of outside) {
    const p = parts[i], s = sizeOf(toBraille(symbols[i]));
    const others = partEdges.filter((_, j) => j !== i).flat();
    let best: { r: Rect; lead: Seg } | null = null, bestScore = Infinity;
    for (let x = MM.MARGIN + s.w / 2; x <= page.w - MM.MARGIN - s.w / 2; x += 2) {
      for (let y = MM.MARGIN + MM.TITLE_ROOM + s.h / 2; y <= page.h - MM.MARGIN - s.h / 2; y += 2) {
        const c: Point = [x, y];
        for (const [a, b] of partEdges[i]) {
          const q = nearestOnSeg(c, a, b), r = rectAt(x, y, s), from = nearestInRect(q, r), len = dist(from, q);
          if (len >= bestScore || len < MM.LEAD_MIN) continue;
          // Point at a spot that is clearly this part: near a junction, a finger can't tell which one is meant.
          const nearOther = Math.min(Infinity, ...others.map(([e, f]) => dist(q, nearestOnSeg(q, e, f))));
          const score = len + 5 * Math.max(0, 8 - nearOther);
          if (score >= bestScore) continue;
          const u: Point = [(q[0] - from[0]) / len, (q[1] - from[1]) / len];
          // The outline must be visible here, not hidden under a part on top of it.
          if (parts.slice(i + 1).some((o) => pointInPolygon(q[0], q[1], o.points))) continue;
          const lead: Seg = [[from[0] + u[0] * MM.CLEAR, from[1] + u[1] * MM.CLEAR], [q[0] - u[0] * 2, q[1] - u[1] * 2]];
          if (allEdges.some(([e, f]) => crosses(from, lead[1], e, f)) || placed.some((o) => rectSeg(o.rect, lead) < MM.CLEAR) || leads.some((l) => segSeg(l[0], l[1], lead[0], lead[1]) < MM.CLEAR)) continue;
          if (free(r)) { best = { r, lead }; bestScore = score; }
        }
      }
    }
    if (best) put(i, best.r, best.lead);
    else warnings.push(`There is no room for the braille label of "${p.name}". Make the parts around it smaller or fewer.`);
  }

  return {
    page,
    outlines: parts.map((p) => ({ partId: p.id, points: p.points })),
    labels: placed.map((o) => o.label),
    symbols: parts.map((p, i) => ({ partId: p.id, symbol: symbols[i], name: p.name })),
    warnings,
  };
}
