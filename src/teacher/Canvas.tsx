import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { centroid, round, yMax } from "../../shared/geometry";
import type { Part, Point } from "../../shared/schema";
import { midpoint, translateClamped } from "./editorState";

export const PALETTE = ["#d9480f", "#1971c2", "#2f9e44", "#9c36b5", "#e67700", "#0b7285", "#c2255c", "#5f3dc4"];
export const colorFor = (i: number) => PALETTE[i % PALETTE.length];

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  parts: Part[];
  suggestions: Part[];
  selectedId: string | null;
  mode: "select" | "draw";
  draft: Point[];
  onSelect: (id: string | null) => void;
  onSnapshot: () => void;
  onSetPoints: (id: string, points: Point[]) => void;
  onInsertPoint: (id: string, index: number, point: Point) => void;
  onRemovePoint: (id: string, index: number) => void;
  onAddDraftPoint: (p: Point) => void;
  onFinishDraw: () => void;
}

type Drag =
  | { kind: "vertex"; id: string; index: number; snapshotted: boolean }
  | { kind: "move"; id: string; start: Point; original: Point[]; snapshotted: boolean };

const pts = (points: readonly Point[]) => points.map((p) => `${p[0]},${p[1]}`).join(" ");

export default function Canvas(p: Props) {
  const ymax = yMax(p.width, p.height);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [unit, setUnit] = useState(0.2); // x-units per screen pixel
  const [cursor, setCursor] = useState<Point | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const update = () => el.clientWidth && setUnit(100 / el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toPoint = (e: { clientX: number; clientY: number }): Point => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return [0, 0];
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [Math.min(100, Math.max(0, q.x)), Math.min(ymax, Math.max(0, q.y))];
  };

  const capture = (e: RPointerEvent) => svgRef.current?.setPointerCapture(e.pointerId);

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const pt = toPoint(e);
    if (p.mode === "draw") setCursor(pt);
    const d = drag.current;
    if (!d) return;
    const part = p.parts.find((x) => x.id === d.id);
    if (!part) return;
    if (d.kind === "vertex") {
      if (!d.snapshotted) { p.onSnapshot(); d.snapshotted = true; }
      p.onSetPoints(d.id, part.points.map((q, i) => (i === d.index ? ([round(pt[0]), round(pt[1])] as Point) : q)));
    } else {
      const dx = pt[0] - d.start[0], dy = pt[1] - d.start[1];
      if (!d.snapshotted) {
        if (Math.hypot(dx, dy) < 4 * unit) return; // a click, not a drag
        p.onSnapshot();
        d.snapshotted = true;
      }
      p.onSetPoints(d.id, translateClamped(d.original, dx, dy, ymax));
    }
  };

  const endDrag = (e: RPointerEvent) => {
    drag.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
  };

  const onBackgroundDown = (e: RPointerEvent) => {
    if (p.mode === "select") {
      p.onSelect(null);
      return;
    }
    const pt = toPoint(e);
    const first = p.draft[0];
    if (first && p.draft.length >= 3 && Math.hypot(first[0] - pt[0], first[1] - pt[1]) < 12 * unit) {
      p.onFinishDraw();
      return;
    }
    p.onAddDraftPoint(pt);
  };

  const r = 7 * unit; // vertex handle radius = 7 screen px
  const fontSize = 2.6;
  const selected = p.parts.find((x) => x.id === p.selectedId);
  const drawing = p.mode === "draw";

  return (
    <svg
      ref={svgRef}
      className={`canvas ${drawing ? "drawing" : ""}`}
      viewBox={`0 0 100 ${round(ymax)}`}
      role="img"
      aria-label="Diagram editor. Use the parts list on the right for keyboard and screen reader control."
      onPointerMove={onMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => setCursor(null)}
      onPointerDown={onBackgroundDown}
      onDoubleClick={() => drawing && p.draft.length >= 3 && p.onFinishDraw()}
    >
      <image href={p.imageUrl} x={0} y={0} width={100} height={ymax} preserveAspectRatio="none" style={{ pointerEvents: "none" }} />

      {p.parts.map((part, i) => {
        const [cx, cy] = centroid(part.points);
        const isSel = part.id === p.selectedId;
        return (
          <g key={part.id} style={{ pointerEvents: drawing ? "none" : "auto" }}>
            <polygon
              points={pts(part.points)}
              fill={colorFor(i)}
              fillOpacity={isSel ? 0.42 : 0.28}
              stroke={colorFor(i)}
              strokeWidth={isSel ? 3 : 2}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              style={{ cursor: "move" }}
              onPointerDown={(e) => {
                e.stopPropagation();
                p.onSelect(part.id);
                drag.current = { kind: "move", id: part.id, start: toPoint(e), original: part.points.map((q) => [...q] as Point), snapshotted: false };
                capture(e);
              }}
            />
            <text x={cx} y={cy} fontSize={fontSize} textAnchor="middle" dominantBaseline="middle" className="part-label">
              {part.name}
            </text>
          </g>
        );
      })}

      {p.suggestions.map((s, i) => {
        const [cx, cy] = centroid(s.points);
        return (
          <g key={s.id} style={{ pointerEvents: "none" }}>
            <polygon points={pts(s.points)} fill="#fab005" fillOpacity={0.18} stroke="#e8590c" strokeWidth={2.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            <circle cx={cx} cy={cy} r={2.2} fill="#e8590c" />
            <text x={cx} y={cy} fontSize={2.6} textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight={700}>{i + 1}</text>
          </g>
        );
      })}

      {!drawing && selected && (
        <g>
          {selected.points.map((a, i) => {
            const b = selected.points[(i + 1) % selected.points.length];
            const [mx, my] = midpoint(a, b);
            return (
              <circle
                key={`m${i}`}
                cx={mx} cy={my} r={r * 0.6}
                className="handle-mid"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  p.onSnapshot();
                  p.onInsertPoint(selected.id, i + 1, [round(mx), round(my)]);
                  drag.current = { kind: "vertex", id: selected.id, index: i + 1, snapshotted: true };
                  capture(e);
                }}
              >
                <title>Drag to add a corner</title>
              </circle>
            );
          })}
          {selected.points.map(([x, y], i) => (
            <circle
              key={`v${i}`}
              cx={x} cy={y} r={r}
              className="handle"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.current = { kind: "vertex", id: selected.id, index: i, snapshotted: false };
                capture(e);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                p.onRemovePoint(selected.id, i);
              }}
            >
              <title>Drag to move. Double-click to remove this corner.</title>
            </circle>
          ))}
        </g>
      )}

      {drawing && (
        <g style={{ pointerEvents: "none" }}>
          {p.draft.length > 0 && (
            <polyline points={pts([...p.draft, ...(cursor ? [cursor] : [])])} fill="none" stroke="#1971c2" strokeWidth={2.5} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
          )}
          {p.draft.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === 0 && p.draft.length >= 3 ? r * 1.5 : r * 0.8} fill={i === 0 ? "#2f9e44" : "#1971c2"} stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      )}
    </svg>
  );
}
