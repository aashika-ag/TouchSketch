import { LIMITS, type Lesson, type Part, type Point } from "./schema.js";

/** Height of the drawing area in x-units. Width is always 100. */
export function yMax(width: number, height: number): number {
  return (100 * height) / width;
}

export function viewBoxFor(l: Pick<Lesson, "width" | "height">): string {
  return `0 0 100 ${round(yMax(l.width, l.height))}`;
}

export function round(n: number, places = 2): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

export function clampPoint([x, y]: Point, ymax: number): Point {
  return [Math.min(100, Math.max(0, x)), Math.min(ymax, Math.max(0, y))];
}

/** Ray casting. Points exactly on an edge may go either way, which is fine for touch. */
export function pointInPolygon(x: number, y: number, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Top-most part under the point (later parts sit on top). */
export function findPartAt(parts: readonly Part[], x: number, y: number): Part | undefined {
  for (let i = parts.length - 1; i >= 0; i--) {
    if (pointInPolygon(x, y, parts[i].points)) return parts[i];
  }
  return undefined;
}

export function polygonArea(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  return Math.abs(s) / 2;
}

export function centroid(poly: readonly Point[]): Point {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    a += f;
    cx += (poly[j][0] + poly[i][0]) * f;
    cy += (poly[j][1] + poly[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = poly.length;
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

function orient(a: Point, b: Point, c: Point): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

/** True if two non-adjacent edges cross (a "bow-tie"). Touching corners are tolerated. */
export function isSelfIntersecting(poly: readonly Point[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue; // adjacent edges
      const c = poly[j], d = poly[(j + 1) % n];
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
}

/** Why a polygon can't be used, or null if it is fine. */
export function polygonProblem(poly: readonly Point[], ymax: number): string | null {
  if (poly.length < LIMITS.POINTS_MIN) return "needs at least 3 points";
  for (const [x, y] of poly) {
    if (x < -0.001 || x > 100.001 || y < -0.001 || y > ymax + 0.001) return "sticks out of the image";
  }
  // Crossing first: a bow-tie has almost no signed area, and "too small" would be the wrong advice.
  if (isSelfIntersecting(poly)) return "crosses over itself";
  if (polygonArea(poly) < LIMITS.MIN_POLYGON_AREA) return "is too small to touch";
  return null;
}

/**
 * Everything that must be true before a lesson is shown to a student.
 * Returns human-readable problems; empty array means publishable.
 */
export function publishProblems(lesson: Pick<Lesson, "width" | "height" | "parts">): string[] {
  const problems: string[] = [];
  const { parts } = lesson;
  if (parts.length < 1) problems.push("Add at least one part.");
  const ymax = yMax(lesson.width, lesson.height);
  const seenNames = new Map<string, number>();
  const seenIds = new Set<string>();
  parts.forEach((p, i) => {
    const label = p.name ? `"${p.name}"` : `Part ${i + 1}`;
    if (seenIds.has(p.id)) problems.push(`${label} has a duplicate id.`);
    seenIds.add(p.id);
    if (/^part \d+$/i.test(p.name.trim())) problems.push(`${label} still has a placeholder name. Say what it is.`);
    if (!p.info.trim()) problems.push(`${label} needs a one-line explanation.`);
    const issue = polygonProblem(p.points, ymax);
    if (issue) problems.push(`${label} ${issue}.`);
    const key = p.name.trim().toLowerCase();
    seenNames.set(key, (seenNames.get(key) ?? 0) + 1);
  });
  for (const [name, count] of seenNames) {
    if (count > 1) problems.push(`Two parts are both called "${name}". Give each part a distinct name.`);
  }
  return problems;
}
