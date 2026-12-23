// Vercel compiles api/ file by file and runs it as native ES modules, WITHOUT bundling.
// tsx and Vite are more forgiving, so code can work locally and still crash once deployed
// (typically: a relative import missing its ".js" extension). This compiles the API the same
// way and calls it under plain Node.   Run: npm run check:deploy
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const out = new URL("../node_modules/.deploy-check/", import.meta.url);
rmSync(out, { recursive: true, force: true });
execSync("npx tsc -p tsconfig.deploy.json", { stdio: "inherit" });
// node_modules/.deploy-check has no package.json of its own; mark it as ESM like the project.
(await import("node:fs")).writeFileSync(new URL("package.json", out), '{"type":"module"}');

for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY", "VERCEL"]) delete process.env[k];
let failed = 0;
const check = (name, ok, got) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got ${got}`}`); if (!ok) failed++; };
const load = async (tag) => (await import(new URL(`api/index.js?${tag}`, out).href)).default;
const url = (p) => `https://example.vercel.app${p}`;

let api;
try { api = await load("a"); check("API loads as unbundled ES modules", true); }
catch (e) { check("API loads as unbundled ES modules", false, `${e.code}: ${e.message.split("\n")[0]}`); process.exit(1); }

let r = await api.fetch(new Request(url("/api/health")));
check("GET /api/health", r.status === 200, r.status);
r = await api.fetch(new Request(url("/api/lessons/demo-heart")));
check("GET a demo lesson", r.status === 200, r.status);

r = await api.fetch(new Request(url("/api/lessons/demo-heart/print.brf")));
check("GET a Braille file", r.status === 200 && (await r.text()).startsWith("the human heart"), r.status);

const png = new Uint8Array(60);
png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
new DataView(png.buffer).setUint32(16, 300);
new DataView(png.buffer).setUint32(20, 300);
const form = new FormData();
form.set("title", "deploy check");
form.set("image", new File([png], "x.png", { type: "image/png" }));
r = await api.fetch(new Request(url("/api/lessons"), { method: "POST", body: form }));
check("POST an upload", r.status === 201, r.status);

process.env.VERCEL = "1";
r = await (await load("b")).fetch(new Request(url("/api/health")));
const body = await r.json();
check("missing Supabase keys give a clear 503, not a crash", r.status === 503 && body.error === "not_configured", r.status);
process.exit(failed ? 1 : 0);
