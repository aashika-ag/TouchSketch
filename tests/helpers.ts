import { expect } from "vitest";
import { createApp } from "../server/app";
import { readConfig } from "../server/config";
import { MemoryStore } from "../server/store";
import type { CreateLessonResponse, Part } from "../shared/schema";

export function fakePng(w = 800, h = 600, extra = 64): Uint8Array {
  const b = new Uint8Array(33 + extra);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  b.set([0, 0, 0, 13], 8);
  b.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

export function fakeJpeg(w = 800, h = 600): Uint8Array {
  // SOI, an APP0 segment (to prove we skip segments), then SOF0 with the size.
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)];
  const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, ...new Array(9).fill(1)];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof]);
}

export function makeApp(env: Record<string, string> = {}, fetchImpl?: typeof fetch) {
  const store = new MemoryStore();
  const config = readConfig(env);
  const app = createApp({ store, config, fetchImpl });
  const json = (body: unknown, token?: string, method = "POST") => ({
    method,
    headers: { "content-type": "application/json", ...(token ? { "x-edit-token": token } : {}) },
    body: JSON.stringify(body),
  });
  const auth = (token: string, method = "GET") => ({ method, headers: { "x-edit-token": token } });

  async function create(opts: { bytes?: Uint8Array; title?: string; name?: string; type?: string; ip?: string } = {}) {
    const form = new FormData();
    form.set("image", new File([(opts.bytes ?? fakePng()) as BlobPart], opts.name ?? "d.png", { type: opts.type ?? "image/png" }));
    if (opts.title !== "") form.set("title", opts.title ?? "Test lesson");
    return app.request("/api/lessons", { method: "POST", body: form, headers: opts.ip ? { "x-forwarded-for": opts.ip } : {} });
  }
  async function createOk(opts?: Parameters<typeof create>[0]) {
    const res = await create(opts);
    expect(res.status).toBe(201);
    return (await res.json()) as CreateLessonResponse;
  }
  return { app, store, json, auth, create, createOk };
}

export const goodParts = (): Part[] => [
  { id: "a", name: "Alpha", info: "The first part.", nameHi: "", infoHi: "", points: [[10, 10], [40, 10], [40, 40], [10, 40]] },
  { id: "b", name: "Beta", info: "The second part.", nameHi: "", infoHi: "", points: [[50, 10], [80, 10], [80, 40], [50, 40]] },
];
