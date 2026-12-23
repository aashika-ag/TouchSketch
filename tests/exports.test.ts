import { describe, expect, it } from "vitest";
import { brfLines, lessonToBrf } from "../shared/braille";
import { DEMO_LESSONS } from "../shared/demo";
import { makeStl } from "../src/teacher/exports";
import { goodParts, makeApp } from "./helpers";

type V = [number, number, number];
const facets = (stl: string) => stl.split("facet normal").slice(1).map((s) => ({
  nz: Number(s.trim().split(/\s+/)[2]),
  v: [...s.matchAll(/vertex (\S+) (\S+) (\S+)/g)].map((m) => m.slice(1, 4).map(Number) as V),
}));
const mapOf = (brf: string) => brf.split("\n\n")[0].split("\n").slice(2).join("");

describe("Braille file (.brf)", () => {
  it("uses Braille ASCII for punctuation, not print characters", () => {
    expect(brfLines("Stop.")).toEqual(["stop4"]);
    expect(brfLines("a, b; c: d? e!")).toEqual(["a1 b2 c3 d8 e6"]);
    expect(brfLines("B12 (cell)")).toEqual(['b#ab "<cell">']);
  });
  for (const lesson of Object.values(DEMO_LESSONS)) {
    it(`${lesson.id}: every part in the key can be found on the map`, () => {
      const map = mapOf(lessonToBrf(lesson));
      lesson.parts.forEach((_, i) => expect(map).toContain("abcdefgh"[i]));
    });
  }
  it("never loses a tiny part", () => {
    const tiny = { ...goodParts()[0], points: [[24.4, 24.4], [25.2, 24.4], [25.2, 25.2]] as [number, number][] };
    expect(mapOf(lessonToBrf({ title: "x", width: 1000, height: 1000, parts: [tiny] }))).toContain("a");
  });
  it("downloads for published lessons only", async () => {
    const { app, json, createOk } = makeApp();
    const { lesson, editToken } = await createOk();
    const url = `/api/lessons/${lesson.id}`;
    await app.request(url, json({ parts: goodParts() }, editToken, "PUT"));
    expect((await app.request(`${url}/print.brf`)).status).toBe(404);
    await app.request(`${url}/publish`, json({ checked: true }, editToken));
    expect((await app.request(`${url}/print.brf`)).status).toBe(200);
  });
});

describe("3D model (.stl)", () => {
  const heart = facets(makeStl(DEMO_LESSONS["demo-heart"]));
  it("is not mirrored: the aorta is at the top and the left ventricle stays on the right", () => {
    const ys = heart.flatMap((f) => f.v).filter((v) => v[2] === 3);
    expect(Math.max(...ys.map((v) => v[1]))).toBeCloseTo((100 - 4) * 1.2); // top of the picture = high y
    expect(ys.some((v) => Math.abs(v[0] - 60 * 1.2) < 0.01 && Math.abs(v[1] - (100 - 94) * 1.2) < 0.01)).toBe(true);
  });
  it("is a closed surface facing outwards", () => {
    for (const lesson of Object.values(DEMO_LESSONS)) {
      const fs = facets(makeStl(lesson)), edges = new Map<string, number>();
      for (const { v } of fs) v.forEach((a, i) => { const k = `${a}|${v[(i + 1) % 3]}`; edges.set(k, (edges.get(k) ?? 0) + 1); });
      for (const [k, n] of edges) expect(edges.get(k.split("|").reverse().join("|"))).toBe(n);
      expect(fs.filter((f) => f.v.every((v) => v[2] === 3)).every((f) => f.nz > 0.99)).toBe(true);
    }
  });
  it("raises parts that sit on top of others", () => {
    const heights = new Set(facets(makeStl(DEMO_LESSONS["demo-plant-cell"])).flatMap((f) => f.v.map((v) => v[2].toFixed(1))));
    expect([...heights].sort()).toEqual(["0.0", "1.0", "3.0", "4.2", "5.4"]);
  });
});
