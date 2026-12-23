import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { ZodError } from "zod";
import {
  EDIT_TOKEN_HEADER,
  LIMITS,
  PublishSchema,
  UpdateLessonSchema,
  type ApiErrorBody,
  type CreateLessonResponse,
  type Lesson,
  type LessonResponse,
  type Part,
} from "../shared/schema.js";
import { DEMO_LESSONS } from "../shared/demo.js";
import { LessonSchema } from "../shared/schema.js";
import { publishProblems, round, yMax } from "../shared/geometry.js";
import type { Config } from "./config.js";
import { imageSizeProblem, sniffImage } from "./image.js";
import { brfBlocker, lessonToBrf } from "../shared/braille.js";
import { MemoryStore, type Store, type StoredLesson } from "./store.js";
import { newEditToken, newLessonId, safeEqual, sha256Hex } from "./util.js";

export interface AppDeps {
  store: Store;
  config: Config;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

const HOUR = 3_600_000;
const ID_RE = /^[a-z0-9-]{3,40}$/;
const JSON_LIMIT = 256 * 1024;
const UPLOAD_LIMIT = LIMITS.IMAGE_MAX_BYTES + 100 * 1024; // picture plus multipart overhead

export function createApp(deps: AppDeps) {
  const { store, config } = deps;
  const now = deps.now ?? (() => new Date());
  const app = new Hono().basePath("/api");

  app.use("*", secureHeaders());

  const fail = (c: Context, status: 400 | 401 | 403 | 404 | 413 | 415 | 422 | 429 | 500 | 502 | 503, error: string, message: string, issues?: string[]) =>
    c.json({ error, message, ...(issues?.length ? { issues } : {}) } satisfies ApiErrorBody, status);

  app.onError((err, c) => {
    if (err instanceof ZodError) return fail(c, 422, "invalid_body", "Some fields are not valid.", zodIssues(err));
    console.error("[api] unhandled", err instanceof Error ? err.message : err);
    return fail(c, 500, "server_error", "Something went wrong on our side. Please try again.");
  });
  app.notFound((c) => fail(c, 404, "not_found", "Not found."));

  const tooBig = (c: Context) => fail(c, 413, "too_large", "That request is too large.");

  // ---- helpers ---------------------------------------------------------------

  const ipKey = async (c: Context) => {
    const raw = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "unknown";
    return (await sha256Hex(`ip:${raw}`)).slice(0, 24);
  };

  /** Loads the lesson and checks the secret edit token. Returns a Response on failure. */
  async function authorize(c: Context): Promise<StoredLesson | Response> {
    const id = c.req.param("id") ?? "";
    if (!ID_RE.test(id) || id.startsWith("demo-")) return fail(c, 404, "not_found", "Lesson not found.");
    const rec = await store.getLesson(id);
    if (!rec) return fail(c, 404, "not_found", "Lesson not found.");
    const token = c.req.header(EDIT_TOKEN_HEADER);
    if (!token) return fail(c, 401, "token_required", "This needs the private edit link.");
    if (!safeEqual(await sha256Hex(token), rec.editTokenHash)) return fail(c, 403, "bad_token", "That edit link is not valid.");
    return rec;
  }
  const isResponse = (x: StoredLesson | Response): x is Response => x instanceof Response;

  // ---- routes ----------------------------------------------------------------

  app.get("/health", (c) => c.json({ ok: true, store: store.kind }));

  // Student side: published lessons and the built-in demos only.
  app.get("/lessons/:id", async (c) => {
    const id = c.req.param("id");
    c.header("Cache-Control", "no-store");
    if (!ID_RE.test(id)) return fail(c, 404, "not_found", "Lesson not found.");
    const demo = DEMO_LESSONS[id];
    if (demo) return c.json({ lesson: demo } satisfies LessonResponse);
    const rec = await store.getLesson(id);
    if (!rec || !rec.lesson.published) return fail(c, 404, "not_found", "This lesson is not available.");
    return c.json({ lesson: rec.lesson } satisfies LessonResponse);
  });

  // One-sheet Braille ASCII file for Braille embossers.
  app.get("/lessons/:id/print.brf", async (c) => {
    const id = c.req.param("id");
    c.header("Cache-Control", "no-store");
    const lesson = !ID_RE.test(id) ? null : (DEMO_LESSONS[id] ?? (await store.getLesson(id))?.lesson);
    if (!lesson?.published) return fail(c, 404, "not_found", "This lesson is not available.");
    const blocker = brfBlocker(lesson);
    if (blocker) return fail(c, 422, "not_printable", blocker);
    const contents = lessonToBrf(lesson);
    return c.body(contents, 200, {
      "Content-Type": "text/plain; charset=us-ascii",
      "Content-Disposition": `attachment; filename="touchsketch-${id}.brf"`,
    });
  });

  // Teacher creates a lesson from a picture.
  app.post("/lessons", bodyLimit({ maxSize: UPLOAD_LIMIT, onError: tooBig }), async (c) => {
    const ip = await ipKey(c);
    if ((await store.countUsage("create", ip, HOUR)) >= config.createPerIpPerHour) {
      return fail(c, 429, "rate_limited", "You have created a lot of lessons in the last hour. Please wait a while.");
    }
    const form = await c.req.parseBody();
    const file = form["image"];
    if (!(file instanceof File)) return fail(c, 422, "image_required", "Choose a PNG or JPEG picture.");
    const titleParsed = LessonSchema.shape.title.safeParse(form["title"]);
    if (!titleParsed.success) return fail(c, 422, "invalid_title", `Give the lesson a title (up to ${LIMITS.TITLE_MAX} characters).`);
    const langParsed = LessonSchema.shape.language.safeParse(form["language"] ?? "en");
    if (!langParsed.success) return fail(c, 422, "invalid_language", "Language must be en or hi.");

    if (file.size > LIMITS.IMAGE_MAX_BYTES) return fail(c, 413, "too_large", "That picture is over 2 MB. Use a smaller one.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = sniffImage(bytes);
    if (!info) return fail(c, 415, "unsupported_image", "Only PNG and JPEG pictures are supported.");
    const sizeProblem = imageSizeProblem(info);
    if (sizeProblem) return fail(c, 422, "bad_image_size", sizeProblem);

    const id = newLessonId();
    const token = newEditToken();
    const imageUrl = await store.saveImage(id, bytes, info);
    const lesson: Lesson = {
      id, title: titleParsed.data, imageUrl, width: info.width, height: info.height,
      language: langParsed.data, published: false, parts: [],
    };
    try {
      await store.createLesson({ lesson, editTokenHash: await sha256Hex(token), checkedAt: null, createdAt: now().toISOString() });
    } catch (e) {
      await store.deleteImage(lesson).catch(() => {});
      throw e;
    }
    await store.recordUsage("create", ip);
    return c.json({ lesson, editToken: token } satisfies CreateLessonResponse, 201);
  });

  // Teacher loads the draft (works even when unpublished).
  app.get("/lessons/:id/edit", async (c) => {
    const rec = await authorize(c);
    if (isResponse(rec)) return rec;
    c.header("Cache-Control", "no-store");
    return c.json({ lesson: rec.lesson } satisfies LessonResponse);
  });

  // Save changes. Any save un-publishes, so unchecked edits can never reach a student.
  app.put("/lessons/:id", bodyLimit({ maxSize: JSON_LIMIT, onError: tooBig }), async (c) => {
    const rec = await authorize(c);
    if (isResponse(rec)) return rec;
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return fail(c, 400, "invalid_json", "The request body was not valid JSON.");
    }
    const body = UpdateLessonSchema.parse(raw);
    if (Object.keys(body).length === 0) return fail(c, 422, "empty_update", "Nothing to save.");
    const next: Lesson = { ...rec.lesson };
    if (body.title !== undefined) next.title = body.title;
    if (body.language !== undefined) next.language = body.language;
    if (body.parts !== undefined) {
      const problems = draftPartProblems(body.parts, next.width, next.height);
      if (problems.length) return fail(c, 422, "invalid_parts", "Some parts cannot be saved.", problems);
      next.parts = body.parts.map(normalisePart);
    }
    next.published = false;
    await store.putLesson({ ...rec, lesson: next, checkedAt: null });
    return c.json({ lesson: next } satisfies LessonResponse);
  });

  // "I have checked this" -> publish. Rechecks everything server-side.
  app.post("/lessons/:id/publish", bodyLimit({ maxSize: 1024, onError: tooBig }), async (c) => {
    const rec = await authorize(c);
    if (isResponse(rec)) return rec;
    const parsed = PublishSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return fail(c, 422, "not_checked", "Confirm that you have checked the lesson before publishing.");
    const problems = publishProblems(rec.lesson);
    if (problems.length) return fail(c, 422, "not_publishable", "Fix these before publishing.", problems);
    const lesson = { ...rec.lesson, published: true };
    await store.putLesson({ ...rec, lesson, checkedAt: now().toISOString() });
    return c.json({ lesson } satisfies LessonResponse);
  });

  app.post("/lessons/:id/unpublish", async (c) => {
    const rec = await authorize(c);
    if (isResponse(rec)) return rec;
    const lesson = { ...rec.lesson, published: false };
    await store.putLesson({ ...rec, lesson, checkedAt: null });
    return c.json({ lesson } satisfies LessonResponse);
  });

  app.delete("/lessons/:id", async (c) => {
    const rec = await authorize(c);
    if (isResponse(rec)) return rec;
    await store.deleteLesson(rec.lesson.id);
    await store.deleteImage(rec.lesson).catch(() => {});
    return c.body(null, 204);
  });

  // Dev only: serves uploaded pictures when running on the in-memory store.
  app.get("/dev-images/:name", (c) => {
    if (!(store instanceof MemoryStore)) return fail(c, 404, "not_found", "Not found.");
    const img = store.getImageByName(c.req.param("name"));
    if (!img) return fail(c, 404, "not_found", "Not found.");
    return c.body(img.bytes as unknown as ArrayBuffer, 200, { "Content-Type": img.mediaType });
  });

  return app;
}

// ---- pure helpers (exported for tests) -------------------------------------------

export function zodIssues(err: ZodError): string[] {
  return err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
}

/** Drafts may be unfinished, but must be well-formed and stay inside the picture. */
export function draftPartProblems(parts: Part[], width: number, height: number): string[] {
  const problems: string[] = [];
  const ymax = yMax(width, height);
  const ids = new Set<string>();
  parts.forEach((p, i) => {
    const label = p.name ? `"${p.name}"` : `Part ${i + 1}`;
    if (ids.has(p.id)) problems.push(`${label}: duplicate id.`);
    ids.add(p.id);
    if (p.points.some(([x, y]) => x < -0.001 || x > 100.001 || y < -0.001 || y > ymax + 0.001)) {
      problems.push(`${label}: sticks out of the picture.`);
    }
  });
  return problems;
}

/** Round to 2 decimals and clamp tiny overshoots, so stored data stays small and tidy. */
export function normalisePart(p: Part): Part {
  return { ...p, points: p.points.map(([x, y]) => [round(Math.max(0, x)), round(Math.max(0, y))] as [number, number]) };
}
