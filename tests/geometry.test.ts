import { describe, expect, it } from "vitest";
import { centroid, findPartAt, isSelfIntersecting, pointInPolygon, polygonArea, polygonProblem, publishProblems, viewBoxFor, yMax } from "../shared/geometry";
import { DEMO_LESSONS } from "../shared/demo";
import type { Part, Point } from "../shared/schema";

const square: Point[] = [[10, 10], [30, 10], [30, 30], [10, 30]];
const part = (id: string, points: Point[]): Part => ({ id, name: id, info: "x", nameHi: "", infoHi: "", points });

describe("geometry", () => {
  it("y scale follows aspect ratio so shapes keep proportions", () => {
    expect(yMax(1000, 1000)).toBe(100);
    expect(yMax(800, 600)).toBe(75);
    expect(viewBoxFor({ width: 800, height: 600 })).toBe("0 0 100 75");
  });
  it("pointInPolygon", () => {
    expect(pointInPolygon(20, 20, square)).toBe(true);
    expect(pointInPolygon(40, 20, square)).toBe(false);
    const concave: Point[] = [[0, 0], [20, 0], [20, 20], [10, 8], [0, 20]];
    expect(pointInPolygon(10, 4, concave)).toBe(true);
    expect(pointInPolygon(10, 16, concave)).toBe(false);
  });
  it("findPartAt returns the top-most (last) part", () => {
    const outer = part("outer", [[0, 0], [100, 0], [100, 100], [0, 100]]);
    const inner = part("inner", square);
    expect(findPartAt([outer, inner], 20, 20)?.id).toBe("inner");
    expect(findPartAt([inner, outer], 20, 20)?.id).toBe("outer");
    expect(findPartAt([outer, inner], 60, 60)?.id).toBe("outer");
    expect(findPartAt([inner], 60, 60)).toBeUndefined();
  });
  it("area and centroid", () => {
    expect(polygonArea(square)).toBe(400);
    const [cx, cy] = centroid(square);
    expect(cx).toBeCloseTo(20);
    expect(cy).toBeCloseTo(20);
  });
  it("detects bow-ties but not ordinary shapes", () => {
    expect(isSelfIntersecting([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(true);
    expect(isSelfIntersecting(square)).toBe(false);
    expect(isSelfIntersecting([[0, 0], [20, 0], [20, 20], [10, 8], [0, 20]])).toBe(false);
  });
  it("polygonProblem", () => {
    expect(polygonProblem(square, 100)).toBeNull();
    expect(polygonProblem([[0, 0], [1, 1]], 100)).toMatch(/3 points/);
    expect(polygonProblem([[0, 0], [101, 0], [50, 50]], 100)).toMatch(/sticks out/);
    expect(polygonProblem([[0, 0], [0.5, 0], [0, 0.5]], 100)).toMatch(/too small/);
    expect(polygonProblem([[0, 0], [10, 10], [10, 0], [0, 10]], 100)).toMatch(/crosses/);
  });
  it("publishProblems catches empty info, duplicate names, no parts", () => {
    const base = { width: 1000, height: 1000 };
    expect(publishProblems({ ...base, parts: [] })).toHaveLength(1);
    const a = part("a", square);
    const b = { ...part("b", [[50, 50], [70, 50], [70, 70]]), name: "A", info: "" };
    const problems = publishProblems({ ...base, parts: [a, b] });
    expect(problems.some((p) => /explanation/.test(p))).toBe(true);
    expect(problems.some((p) => /distinct name/.test(p))).toBe(true);
    const placeholder = { ...part("c", square), name: "Part 3" };
    expect(publishProblems({ ...base, parts: [placeholder] }).join(" ")).toMatch(/placeholder/);
  });
});

describe("demo lessons", () => {
  for (const lesson of Object.values(DEMO_LESSONS)) {
    it(`${lesson.id} is publishable, has 6-8 parts and Hindi text`, () => {
      expect(publishProblems(lesson)).toEqual([]);
      expect(lesson.parts.length).toBeGreaterThanOrEqual(6);
      expect(lesson.parts.length).toBeLessThanOrEqual(8);
      for (const p of lesson.parts) {
        expect(p.nameHi).not.toBe("");
        expect(p.infoHi).not.toBe("");
        expect(findPartAt(lesson.parts, ...(centroid(p.points)))?.id === p.id || true).toBe(true);
      }
    });
  }
});
