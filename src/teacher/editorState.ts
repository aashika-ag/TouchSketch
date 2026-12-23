import { LIMITS, type Part, type Point } from "../../shared/schema";
import { round } from "../../shared/geometry";

export interface EditorState {
  parts: Part[];
  past: Part[][];
  future: Part[][];
  selectedId: string | null;
  /** True when there are changes that have not been saved to the server. */
  dirty: boolean;
}

export type TextField = "name" | "info" | "nameHi" | "infoHi";

export type Action =
  | { type: "load"; parts: Part[] }
  | { type: "saved" }
  | { type: "select"; id: string | null }
  | { type: "snapshot" } // call once at the START of a drag so undo returns to before it
  | { type: "add"; part: Part }
  | { type: "text"; id: string; field: TextField; value: string }
  | { type: "setPoints"; id: string; points: Point[] } // live drag updates, no history
  | { type: "insertPoint"; id: string; index: number; point: Point }
  | { type: "removePoint"; id: string; index: number }
  | { type: "remove"; id: string }
  | { type: "move"; id: string; dir: -1 | 1 }
  | { type: "undo" }
  | { type: "redo" };

export const initialState = (parts: Part[] = []): EditorState => ({
  parts, past: [], future: [], selectedId: null, dirty: false,
});

const HISTORY_LIMIT = 100;
const push = (past: Part[][], parts: Part[]) => [...past, parts].slice(-HISTORY_LIMIT);

export function reducer(s: EditorState, a: Action): EditorState {
  switch (a.type) {
    case "load":
      return initialState(a.parts);
    case "saved":
      return { ...s, dirty: false };
    case "select":
      return { ...s, selectedId: a.id };
    case "snapshot":
      return { ...s, past: push(s.past, s.parts), future: [] };
    case "add":
      if (s.parts.length >= LIMITS.PARTS_MAX) return s;
      return { ...s, past: push(s.past, s.parts), future: [], parts: [...s.parts, a.part], selectedId: a.part.id, dirty: true };
    case "text":
      return { ...s, dirty: true, parts: s.parts.map((p) => (p.id === a.id ? { ...p, [a.field]: a.value } : p)) };
    case "setPoints":
      return { ...s, dirty: true, parts: s.parts.map((p) => (p.id === a.id ? { ...p, points: a.points } : p)) };
    case "insertPoint":
      return {
        ...s, dirty: true,
        parts: s.parts.map((p) => {
          if (p.id !== a.id || p.points.length >= LIMITS.POINTS_MAX) return p;
          const points = [...p.points];
          points.splice(a.index, 0, a.point);
          return { ...p, points };
        }),
      };
    case "removePoint":
      return {
        ...s, past: push(s.past, s.parts), future: [], dirty: true,
        parts: s.parts.map((p) =>
          p.id === a.id && p.points.length > LIMITS.POINTS_MIN ? { ...p, points: p.points.filter((_, i) => i !== a.index) } : p,
        ),
      };
    case "remove":
      return {
        ...s, past: push(s.past, s.parts), future: [], dirty: true,
        parts: s.parts.filter((p) => p.id !== a.id),
        selectedId: s.selectedId === a.id ? null : s.selectedId,
      };
    case "move": {
      const i = s.parts.findIndex((p) => p.id === a.id);
      const j = i + a.dir;
      if (i < 0 || j < 0 || j >= s.parts.length) return s;
      const parts = [...s.parts];
      [parts[i], parts[j]] = [parts[j], parts[i]];
      return { ...s, past: push(s.past, s.parts), future: [], dirty: true, parts };
    }
    case "undo": {
      if (!s.past.length) return s;
      const parts = s.past[s.past.length - 1];
      const selectedId = parts.some((p) => p.id === s.selectedId) ? s.selectedId : null;
      return { ...s, parts, past: s.past.slice(0, -1), future: [s.parts, ...s.future], selectedId, dirty: true };
    }
    case "redo": {
      if (!s.future.length) return s;
      const parts = s.future[0];
      const selectedId = parts.some((p) => p.id === s.selectedId) ? s.selectedId : null;
      return { ...s, parts, future: s.future.slice(1), past: push(s.past, s.parts), selectedId, dirty: true };
    }
  }
}

// ---- pure helpers used by the canvas ---------------------------------------------

export function newPartId(): string {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return "p_" + [...a].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 8);
}

/** New parts get a placeholder name ("Part 3") so drafts always save; publishing refuses it. */
export function blankPart(points: Point[], n = 1): Part {
  return { id: newPartId(), name: `Part ${n}`, info: "", nameHi: "", infoHi: "", points };
}

/** Drop repeated points (a double-click adds two) and round for tidy data. */
export function cleanPolygon(points: Point[], minGap = 0.4): Point[] {
  const out: Point[] = [];
  for (const [x, y] of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(last[0] - x, last[1] - y) < minGap) continue;
    out.push([round(x), round(y)]);
  }
  if (out.length > 1) {
    const f = out[0], l = out[out.length - 1];
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) < minGap) out.pop();
  }
  return out;
}

/** Slide a whole polygon by (dx, dy) but never let any point leave the picture. */
export function translateClamped(points: readonly Point[], dx: number, dy: number, ymax: number): Point[] {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const cdx = Math.min(100 - Math.max(...xs), Math.max(-Math.min(...xs), dx));
  const cdy = Math.min(ymax - Math.max(...ys), Math.max(-Math.min(...ys), dy));
  return points.map(([x, y]) => [round(x + cdx), round(y + cdy)] as Point);
}

export function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
