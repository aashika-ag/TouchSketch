import { describe, expect, it, vi } from "vitest";
import { fakeJpeg, fakePng, goodParts, makeApp } from "./helpers";
import { DEMO_LESSONS } from "../shared/demo";
import type { Lesson } from "../shared/schema";

describe("lessons API", () => {
  it("health and demo lessons", async () => {
    const { app } = makeApp();
    expect(await (await app.request("/api/health")).json()).toEqual({ ok: true, store: "memory" });
    const res = await app.request("/api/lessons/demo-heart");
    expect(res.status).toBe(200);
    expect(((await res.json()) as { lesson: Lesson }).lesson.parts.length).toBe(DEMO_LESSONS["demo-heart"].parts.length);
    expect((await app.request("/api/lessons/nope")).status).toBe(404);
  });

  it("creates a lesson, hides the draft from students, never leaks secrets", async () => {
    const { app, createOk } = makeApp();
    const { lesson, editToken } = await createOk({ bytes: fakeJpeg(1000, 500), name: "x.jpg", type: "image/jpeg" });
    expect(lesson).toMatchObject({ title: "Test lesson", width: 1000, height: 500, published: false, parts: [], language: "en" });
    expect(editToken.length).toBeGreaterThanOrEqual(40);
    expect(JSON.stringify(lesson)).not.toContain(editToken);
    const pub = await app.request(`/api/lessons/${lesson.id}`);
    expect(pub.status).toBe(404);
    const edit = await app.request(`/api/lessons/${lesson.id}/edit`, { headers: { "x-edit-token": editToken } });
    expect(edit.status).toBe(200);
    const text = await edit.text();
    expect(text).not.toMatch(/hash|token/i);
  });

  it("serves the uploaded picture in dev mode", async () => {
    const { app, createOk } = makeApp();
    const { lesson } = await createOk();
    const img = await app.request(lesson.imageUrl);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/png");
  });

  it("rejects bad uploads", async () => {
    const { app, create } = makeApp();
    expect((await create({ bytes: new TextEncoder().encode("<svg/>"), name: "evil.png" })).status).toBe(415);
    expect((await create({ bytes: fakePng(50, 50) })).status).toBe(422);
    expect((await create({ title: "" })).status).toBe(422);
    expect((await create({ bytes: fakePng(800, 600, 2 * 1024 * 1024) })).status).toBe(413);
    const noFile = new FormData();
    noFile.set("title", "x");
    expect((await app.request("/api/lessons", { method: "POST", body: noFile })).status).toBe(422);
  });

  it("rate-limits lesson creation per client", async () => {
    const { create } = makeApp({ CREATE_PER_IP_PER_HOUR: "2" });
    expect((await create({ ip: "1.1.1.1" })).status).toBe(201);
    expect((await create({ ip: "1.1.1.1" })).status).toBe(201);
    expect((await create({ ip: "1.1.1.1" })).status).toBe(429);
    expect((await create({ ip: "2.2.2.2" })).status).toBe(201);
  });

  it("protects every teacher route with the edit token", async () => {
    const { app, json, auth, createOk } = makeApp();
    const { lesson, editToken } = await createOk();
    const id = lesson.id;
    const routes: [string, string][] = [["GET", `/edit`], ["PUT", ``], ["POST", `/publish`], ["POST", `/unpublish`], ["DELETE", ``]];
    for (const [method, tail] of routes) {
      const url = `/api/lessons/${id}${tail}`;
      expect((await app.request(url, { method })).status, `${method} ${tail} no token`).toBe(401);
      expect((await app.request(url, auth("wrong-token", method))).status, `${method} ${tail} bad token`).toBe(403);
    }
    // Demo lessons are read-only, whatever token is sent.
    expect((await app.request("/api/lessons/demo-heart", json({ title: "hacked" }, editToken, "PUT"))).status).toBe(404);
    expect((await app.request("/api/lessons/demo-heart", auth(editToken, "DELETE"))).status).toBe(404);
  });

  it("saves parts, validates them, normalises numbers", async () => {
    const { app, json, createOk } = makeApp();
    const { lesson, editToken } = await createOk({ bytes: fakePng(800, 600) }); // yMax = 75
    const put = (body: unknown) => app.request(`/api/lessons/${lesson.id}`, json(body, editToken, "PUT"));

    const ok = await put({ parts: [{ ...goodParts()[0], points: [[10.12345, 10], [40, 10], [40, 40.6789], [10, 40]] }] });
    expect(ok.status).toBe(200);
    const saved = ((await ok.json()) as { lesson: Lesson }).lesson;
    expect(saved.parts[0].points[0]).toEqual([10.12, 10]);
    expect(saved.parts[0].points[2]).toEqual([40, 40.68]);

    expect((await put({ parts: [{ ...goodParts()[0], points: [[10, 10], [40, 10], [40, 76]] }] })).status).toBe(422); // beyond yMax 75
    expect((await put({ parts: [{ ...goodParts()[0], points: [[10, 10], [101, 10], [40, 40]] }] })).status).toBe(422);
    expect((await put({ parts: [goodParts()[0], goodParts()[0]] })).status).toBe(422); // duplicate ids
    expect((await put({ parts: [{ ...goodParts()[0], name: "" }] })).status).toBe(422);
    expect((await put({ parts: [{ ...goodParts()[0], points: [[1, 1], [2, 2]] }] })).status).toBe(422);
    expect((await put({ parts: [{ ...goodParts()[0], name: "x".repeat(61) }] })).status).toBe(422);
    expect((await put({ parts: Array.from({ length: 13 }, (_, i) => ({ ...goodParts()[0], id: `p${i}` })) })).status).toBe(422);
    expect((await put({ published: true })).status).toBe(422); // cannot sneak a publish through PUT
    expect((await put({ title: "" })).status).toBe(422);
    expect((await app.request(`/api/lessons/${lesson.id}`, { method: "PUT", headers: { "x-edit-token": editToken, "content-type": "application/json" }, body: "not json" })).status).toBe(400);
    expect((await put({})).status).toBe(422);
  });

  it("publish needs the checked box and a clean lesson", async () => {
    const { app, json, createOk } = makeApp();
    const { lesson, editToken } = await createOk();
    const url = (t: string) => `/api/lessons/${lesson.id}/${t}`;
    const publish = (body: unknown) => app.request(url("publish"), json(body, editToken));
    const save = (parts: unknown) => app.request(`/api/lessons/${lesson.id}`, json({ parts }, editToken, "PUT"));

    expect((await publish({ checked: true })).status).toBe(422); // no parts yet
    await save(goodParts());
    expect((await publish({})).status).toBe(422);
    expect((await publish({ checked: false })).status).toBe(422);
    expect(((await (await publish({})).json()) as { error: string }).error).toBe("not_checked");
    expect((await app.request(`/api/lessons/${lesson.id}`)).status).toBe(404); // still hidden

    await save([{ ...goodParts()[0], info: "" }, goodParts()[1]]);
    const missingInfo = await publish({ checked: true });
    expect(missingInfo.status).toBe(422);
    expect(((await missingInfo.json()) as { issues: string[] }).issues.join(" ")).toMatch(/explanation/);

    await save([goodParts()[0], { ...goodParts()[1], name: "alpha" }]);
    expect(((await (await publish({ checked: true })).json()) as { issues: string[] }).issues.join(" ")).toMatch(/distinct name/);

    await save([{ ...goodParts()[0], points: [[10, 10], [40, 40], [40, 10], [10, 40]] }]);
    expect(((await (await publish({ checked: true })).json()) as { issues: string[] }).issues.join(" ")).toMatch(/crosses/);

    await save(goodParts());
    const ok = await publish({ checked: true });
    expect(ok.status).toBe(200);
    const student = await app.request(`/api/lessons/${lesson.id}`);
    expect(student.status).toBe(200);
    const body = await student.text();
    expect(body).toContain("Alpha");
    expect(body).not.toMatch(/hash|token/i);
  });

  it("any edit pulls a published lesson back to draft", async () => {
    const { app, json, createOk } = makeApp();
    const { lesson, editToken } = await createOk();
    await app.request(`/api/lessons/${lesson.id}`, json({ parts: goodParts() }, editToken, "PUT"));
    await app.request(`/api/lessons/${lesson.id}/publish`, json({ checked: true }, editToken));
    expect((await app.request(`/api/lessons/${lesson.id}`)).status).toBe(200);
    await app.request(`/api/lessons/${lesson.id}`, json({ title: "Changed" }, editToken, "PUT"));
    expect((await app.request(`/api/lessons/${lesson.id}`)).status).toBe(404);
  });

  it("unpublish and delete", async () => {
    const { app, json, auth, createOk } = makeApp();
    const { lesson, editToken } = await createOk();
    await app.request(`/api/lessons/${lesson.id}`, json({ parts: goodParts() }, editToken, "PUT"));
    await app.request(`/api/lessons/${lesson.id}/publish`, json({ checked: true }, editToken));
    expect((await app.request(`/api/lessons/${lesson.id}/unpublish`, auth(editToken, "POST"))).status).toBe(200);
    expect((await app.request(`/api/lessons/${lesson.id}`)).status).toBe(404);
    expect((await app.request(`/api/lessons/${lesson.id}`, auth(editToken, "DELETE"))).status).toBe(204);
    expect((await app.request(`/api/lessons/${lesson.id}/edit`, auth(editToken))).status).toBe(404);
    expect((await app.request(lesson.imageUrl)).status).toBe(404);
  });
});
