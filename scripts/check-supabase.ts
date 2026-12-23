// One-off smoke test for your real Supabase project. Run after you've applied supabase/schema.sql
// and filled SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env:   npm run check:supabase
// It creates a throwaway lesson, reads it back, updates it, counts usage, then deletes everything.
import { readConfig } from "../server/config";
import { createSupabaseStore } from "../server/supabase-store";
import { sniffImage } from "../server/image";
import { newLessonId } from "../server/util";

try { process.loadEnvFile(".env"); } catch { /* env may come from the shell */ }
const cfg = readConfig(process.env);
if (!cfg.supabaseUrl || !cfg.supabaseKey) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env first.");
  process.exit(1);
}
const store = createSupabaseStore(cfg.supabaseUrl, cfg.supabaseKey, cfg.bucket);

// Smallest valid 1x1 PNG, padded in the header so our size sniffer reports 200x200 for the check.
const png = new Uint8Array(40);
png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 0);
new DataView(png.buffer).setUint32(16, 200);
new DataView(png.buffer).setUint32(20, 200);
const info = sniffImage(png)!;

const id = newLessonId();
let ok = true;
const step = async (name: string, fn: () => Promise<boolean>) => {
  try { const r = await fn(); console.log(`${r ? "PASS" : "FAIL"}  ${name}`); ok &&= r; }
  catch (e) { console.log(`FAIL  ${name}: ${e instanceof Error ? e.message : e}`); ok = false; }
};
let url = "";
const lesson = () => ({ id, title: "smoke", imageUrl: url, width: 200, height: 200, language: "en" as const, published: false, parts: [] });

await step("upload image to bucket", async () => { url = await store.saveImage(id, png, info); return url.startsWith("http"); });
await step("image is publicly readable", async () => (await fetch(url)).ok);
await step("create lesson row", async () => { await store.createLesson({ lesson: lesson(), editTokenHash: "h", checkedAt: null, createdAt: new Date().toISOString() }); return true; });
await step("read it back", async () => (await store.getLesson(id))?.lesson.title === "smoke");
await step("update (publish) it", async () => { await store.putLesson({ lesson: { ...lesson(), published: true }, editTokenHash: "h", checkedAt: null, createdAt: new Date().toISOString() }); return (await store.getLesson(id))?.lesson.published === true; });
await step("load image bytes server-side", async () => (await store.loadImage(lesson()))?.bytes.length === png.length);
await step("usage counter", async () => { await store.recordUsage("check", id); return (await store.countUsage("check", id, 60_000)) === 1; });
await step("clean up", async () => { await store.deleteLesson(id); await store.deleteImage(lesson()); return (await store.getLesson(id)) === null; });
console.log(ok ? "\nSupabase is wired correctly." : "\nSomething is off: read the FAIL lines above.");
process.exit(ok ? 0 : 1);
