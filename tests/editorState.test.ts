import { describe, expect, it } from "vitest";
import { blankPart, cleanPolygon, initialState, reducer, translateClamped, type EditorState } from "../src/teacher/editorState";
import { LIMITS, type Part } from "../shared/schema";

const sq = (id: string): Part => ({ ...blankPart([[10, 10], [30, 10], [30, 30], [10, 30]]), id, name: id });
const run = (s: EditorState, ...actions: Parameters<typeof reducer>[1][]) => actions.reduce(reducer, s);

describe("editor state", () => {
  it("add selects the new part, marks dirty, and is undoable", () => {
    let s = run(initialState(), { type: "add", part: sq("a") });
    expect(s.selectedId).toBe("a");
    expect(s.dirty).toBe(true);
    s = run(s, { type: "undo" });
    expect(s.parts).toHaveLength(0);
    s = run(s, { type: "redo" });
    expect(s.parts.map((p) => p.id)).toEqual(["a"]);
  });
  it("a whole drag is ONE undo step", () => {
    let s = run(initialState([sq("a")]), { type: "snapshot" });
    for (let i = 1; i <= 20; i++) s = run(s, { type: "setPoints", id: "a", points: [[10 + i, 10], [30 + i, 10], [30 + i, 30], [10 + i, 30]] });
    expect(s.parts[0].points[0][0]).toBe(30);
    s = run(s, { type: "undo" });
    expect(s.parts[0].points[0][0]).toBe(10);
  });
  it("cannot remove points below 3 or add beyond limits", () => {
    let s = initialState([sq("a")]);
    s = run(s, { type: "removePoint", id: "a", index: 0 });
    expect(s.parts[0].points).toHaveLength(3);
    s = run(s, { type: "removePoint", id: "a", index: 0 });
    expect(s.parts[0].points).toHaveLength(3);
    let many = initialState();
    for (let i = 0; i < LIMITS.PARTS_MAX + 3; i++) many = run(many, { type: "add", part: sq(`p${i}`) });
    expect(many.parts).toHaveLength(LIMITS.PARTS_MAX);
  });
  it("insert point, reorder, delete, text edits", () => {
    let s = run(initialState([sq("a"), sq("b")]), { type: "insertPoint", id: "a", index: 1, point: [20, 5] });
    expect(s.parts[0].points[1]).toEqual([20, 5]);
    s = run(s, { type: "move", id: "a", dir: 1 });
    expect(s.parts.map((p) => p.id)).toEqual(["b", "a"]);
    s = run(s, { type: "move", id: "a", dir: 1 }); // already last
    expect(s.parts.map((p) => p.id)).toEqual(["b", "a"]);
    s = run(s, { type: "text", id: "a", field: "info", value: "hello" });
    expect(s.parts[1].info).toBe("hello");
    s = run(s, { type: "select", id: "a" }, { type: "remove", id: "a" });
    expect(s.parts.map((p) => p.id)).toEqual(["b"]);
    expect(s.selectedId).toBeNull();
  });
  it("saved clears dirty; load resets history", () => {
    let s = run(initialState(), { type: "add", part: sq("a") }, { type: "saved" });
    expect(s.dirty).toBe(false);
    s = run(s, { type: "load", parts: [] });
    expect(s.past).toEqual([]);
  });
  it("cleanPolygon removes double-click duplicates and a closing repeat", () => {
    expect(cleanPolygon([[1, 1], [1.1, 1.1], [20, 1], [20, 20], [1.05, 1.02]])).toEqual([[1, 1], [20, 1], [20, 20]]);
  });
  it("translateClamped keeps shapes inside the picture", () => {
    const pts = sq("a").points;
    expect(translateClamped(pts, 500, 500, 75).map((p) => p[0]).sort((a, b) => a - b)).toEqual([80, 80, 100, 100]);
    expect(translateClamped(pts, 500, 500, 75).map((p) => p[1]).sort((a, b) => a - b)).toEqual([55, 55, 75, 75]);
    expect(translateClamped(pts, -500, -500, 75)[0]).toEqual([0, 0]);
  });
});
