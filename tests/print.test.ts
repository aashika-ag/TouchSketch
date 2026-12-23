import { describe, expect, it } from "vitest";
import { labelSymbols, simplify, toBraille, toUnicode, unsupportedChars, wrapBraille } from "../shared/braille";
import { MM, planTactile, printBlocker, type TactilePlan } from "../shared/tactile";
import { DEMO_LESSONS } from "../shared/demo";
import type { Part, Point } from "../shared/schema";
import { goodParts, makeApp } from "./helpers";

const br = (s: string) => toUnicode(toBraille(s));
const part = (name: string, points: Point[]): Part => ({ id: name, name, info: "x", nameHi: "", infoHi: "", points });
const box = (x: number, y: number, w: number, h = w): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** Independent of the planner's own maths: walk every outline in 0.25 mm steps. */
function nearestInk(plan: TactilePlan, x: number, y: number) {
  let best = Infinity;
  for (const { points } of plan.outlines) points.forEach((a, i) => {
    const b = points[(i + 1) % points.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
    for (let k = 0; k <= n; k++) best = Math.min(best, Math.hypot(a[0] + ((b[0] - a[0]) * k) / n - x, a[1] + ((b[1] - a[1]) * k) / n - y));
  });
  return best - MM.LINE / 2 - MM.DOT / 2;
}
const dots = (l: TactilePlan["labels"][number]) => l.cells.flatMap((c, i) => c.map((d) => [l.x + i * MM.CELL + (d > 3 ? MM.DOT_GAP : 0), l.y + ((d - 1) % 3) * MM.DOT_GAP] as Point));

describe("braille", () => {
  it("writes the whole alphabet", () => expect(br("abcdefghijklmnopqrstuvwxyz")).toBe("⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵"));
  it("capitals, numbers and punctuation", () => {
    expect(br("Left atrium")).toBe("⠠⠇⠑⠋⠞⠀⠁⠞⠗⠊⠥⠍");
    expect(br("DNA")).toBe("⠠⠠⠙⠝⠁");
    expect(br("25")).toBe("⠼⠃⠑");
    expect(br("3.5")).toBe("⠼⠉⠲⠑");
    expect(br("2a")).toBe("⠼⠃⠰⠁"); // not "21"
    expect(br("Vitamin B12")).toBe("⠠⠧⠊⠞⠁⠍⠊⠝⠀⠠⠃⠼⠁⠃");
    expect(br("Why?")).toBe("⠠⠺⠓⠽⠦");
  });
  it("folds accents and refuses what it can't write", () => {
    expect(simplify("Œsophagus – café’s")).toContain("- cafe's");
    expect(unsupportedChars("Café")).toEqual([]);
    expect(unsupportedChars("हृदय").length).toBeGreaterThan(0);
  });
  it("wraps at spaces, within the width", () => {
    const lines = wrapBraille("Large central vacuole of the plant cell", 16);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.every((l) => l.length <= 16)).toBe(true);
    expect(wrapBraille("a".repeat(50), 20).every((l) => l.length <= 20)).toBe(true);
  });
  it("labels are unique, two letters, and never ambiguous in height", () => {
    const names = ["Left atrium", "Large artery", "Lower arm", "Aorta", "A", "Bee", "Cab", "Bead", "42", "Left arch", "Lava", "La"];
    const s = labelSymbols(names);
    expect(new Set(s).size).toBe(names.length);
    for (const x of s) { expect(x).toMatch(/^[a-z]{2}$/); expect(toBraille(x).flat().some((d) => d === 3 || d === 6)).toBe(true); }
    expect(s[0]).toBe("la");
  });
});

describe("tactile layout", () => {
  for (const lesson of Object.values(DEMO_LESSONS)) {
    it(`${lesson.id}: no warnings, every label clear of every line and on the page`, () => {
      const plan = planTactile(lesson);
      expect(plan.warnings).toEqual([]);
      expect(plan.labels).toHaveLength(lesson.parts.length);
      for (const l of plan.labels) for (const [x, y] of dots(l)) {
        expect(nearestInk(plan, x, y)).toBeGreaterThanOrEqual(3);
        expect(x > 10 && x < plan.page.w - 10 && y > 10 && y < plan.page.h - 10).toBe(true);
      }
      for (const l of plan.labels) if (l.lead) {
        expect(Math.hypot(l.lead[0][0] - l.lead[1][0], l.lead[0][1] - l.lead[1][1])).toBeGreaterThan(5); // clearly a line, not a dot
        for (const [x, y] of dots(l)) expect(Math.hypot(x - l.lead[0][0], y - l.lead[0][1])).toBeGreaterThan(3);
      }
    });
  }
  it("warns about small and crowded parts, but not about shared borders", () => {
    const plan = (...parts: Part[]) => planTactile({ width: 1000, height: 1000, parts }).warnings.join(" ");
    expect(plan(part("Dot", box(50, 50, 4)))).toMatch(/too small/);
    expect(plan(part("One", box(10, 10, 30)), part("Two", box(42, 10, 30)))).toMatch(/too close/);
    expect(plan(part("One", box(10, 10, 30)), part("Two", box(40, 10, 30)))).toBe("");
  });
  it("lead lines point at one part, not at a junction", () => {
    const plan = planTactile(DEMO_LESSONS["demo-digestive"]);
    const mouth = plan.outlines.find((o) => o.partId === "dig-mouth")!, tip = plan.labels.find((l) => l.partId === "dig-esophagus")!.lead![1];
    expect(Math.min(...mouth.points.map(([x, y]) => Math.hypot(x - tip[0], y - tip[1])))).toBeGreaterThan(8);
  });
  it("turns the paper to suit the picture", () => {
    expect(planTactile({ width: 1000, height: 500, parts: goodParts() }).page).toEqual({ w: 297, h: 210 });
    expect(planTactile({ width: 500, height: 1000, parts: goodParts() }).page).toEqual({ w: 210, h: 297 });
  });
  it("blocks names it can't write", () => {
    expect(printBlocker({ title: "ok", parts: goodParts() })).toBeNull();
    expect(printBlocker({ title: "हृदय", parts: [] })).toMatch(/English/);
  });
});
