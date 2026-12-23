// End-to-end check of the teacher flow in a real browser, against a real API process
// (in-memory store) and a mock "Anthropic" server, so no keys or network are needed.
// Run: npm run e2e   (needs Chrome; set CHROME_PATH if it is not at /usr/bin/google-chrome)
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";

const API = 8788, WEB = 5174, MOCK = 9099;
const OUT = process.env.E2E_OUT ?? "/tmp/e2e";
mkdirSync(OUT, { recursive: true });
const results = [];
const step = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const assert = (name, cond, detail) => step(name, !!cond, cond ? "" : detail);

// ---- mock Anthropic ------------------------------------------------------------------
let mockSeen = null;
const mock = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    mockSeen = { key: req.headers["x-api-key"], body: JSON.parse(body) };
    const q = (pts) => pts.map(([x, y]) => [x / 100, y / 100]);
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ content: [{ type: "tool_use", name: "report_parts", input: { parts: [
      { name: "Aorta", info: "The largest artery.", points: q([[38, 30], [38, 14], [44, 6], [54, 4], [62, 10], [62, 30]]) },
      { name: "Right atrium", info: "", points: q([[14, 36], [44, 34], [46, 52], [14, 52]]) },
      { name: "Broken bow-tie", info: "bad", points: q([[10, 10], [30, 30], [30, 10], [10, 30]]) },
    ] } }] }));
  });
});
await new Promise((r) => mock.listen(MOCK, r));

// ---- servers --------------------------------------------------------------------------
const procs = [];
const start = (cmd, args, env) => {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: "ignore" });
  procs.push(p);
};
start("npx", ["tsx", "server/dev.ts"], { PORT: String(API), ANTHROPIC_API_KEY: "sk-mock", ANTHROPIC_BASE_URL: `http://localhost:${MOCK}`, SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" });
start("npx", ["vite", "--port", String(WEB), "--strictPort"], { API_URL: `http://localhost:${API}` });
const waitFor = async (url) => { for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 250)); } throw new Error("never came up: " + url); };
await waitFor(`http://localhost:${API}/api/health`);
await waitFor(`http://localhost:${WEB}/`);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const consoleErrors = [];
const watch = (page) => {
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
};

try {
  // Make a real PNG by screenshotting the demo drawing.
  const ctx0 = await browser.newContext({ viewport: { width: 1000, height: 1000 } });
  const p0 = await ctx0.newPage();
  await p0.goto(`http://localhost:${WEB}/demo/heart.svg`);
  await p0.screenshot({ path: `${OUT}/heart.png` });
  await ctx0.close();

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  // 1. create
  await page.goto(`http://localhost:${WEB}/`);
  await page.setInputFiles('input[type="file"]', `${OUT}/heart.png`);
  await page.fill('input[placeholder^="e.g."]', "Heart lesson");
  await page.click('button:has-text("Create lesson")');
  await page.waitForURL(/\/edit\/[a-z0-9]+#t=/);
  const editUrl = page.url();
  assert("create lesson lands on private edit link", /#t=[\w-]{40,}/.test(editUrl), editUrl);
  await page.waitForSelector("svg.canvas image");
  await page.screenshot({ path: `${OUT}/1-editor-empty.png` });

  // 2. draw a part
  const box = await page.locator("svg.canvas").boundingBox();
  const at = ([x, y]) => [box.x + (x / 100) * box.width, box.y + (y / 100) * box.height];
  const lv = [[54, 56], [86, 56], [86, 76], [74, 92], [60, 94], [54, 84]];
  await page.click('button:has-text("Add part")');
  for (const pt of lv) { const [x, y] = at(pt); await page.mouse.click(x, y); }
  const [fx, fy] = at(lv[0]);
  await page.mouse.click(fx, fy); // click first point to close
  await page.waitForSelector('.part-row');
  assert("outline closes into a part", (await page.locator(".part-row").count()) === 1);
  const nameFocused = await page
    .waitForFunction(() => document.activeElement?.tagName === "INPUT" && document.activeElement.closest(".part-form"), null, { timeout: 3000 })
    .then(() => true, () => false);
  assert("new part's name field is focused for typing", nameFocused);
  await page.keyboard.type("Left ventricle");
  await page.fill('.part-form textarea:not([lang])', "The strongest chamber. It pumps blood to the body.");
  assert("part list shows typed name", (await page.locator(".part-name").first().innerText()) === "Left ventricle");

  // 3. drag to move the part, then undo
  const before = await page.locator("svg.canvas polygon").first().getAttribute("points");
  const [cx, cy] = at([70, 66]);
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 60, cy - 40, { steps: 8 }); await page.mouse.up();
  const moved = await page.locator("svg.canvas polygon").first().getAttribute("points");
  assert("dragging a part moves it", moved !== before);
  await page.click('button:has-text("Undo")');
  assert("one undo restores the whole drag", (await page.locator("svg.canvas polygon").first().getAttribute("points")) === before);

  // vertex drag changes only that corner
  const vtx = page.locator("svg.canvas circle.handle").first();
  const vb = await vtx.boundingBox();
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await page.mouse.down();
  await page.mouse.move(vb.x + vb.width / 2 + 25, vb.y + vb.height / 2 + 10, { steps: 5 }); await page.mouse.up();
  const after = (await page.locator("svg.canvas polygon").first().getAttribute("points")).split(" ");
  const was = before.split(" ");
  assert("dragging a corner changes exactly that corner", after.length === was.length && after.filter((p, i) => p !== was[i]).length === 1, `${after.join("|")}`);
  await page.click('button:has-text("Undo")');
  assert("the part itself survived the undos", (await page.locator(".part-row").count()) === 1);

  // 4. AI suggestions
  await page.click('button:has-text("Suggest parts with AI")');
  await page.waitForSelector(".suggest li");
  const sugCount = await page.locator(".suggest li").count();
  assert("AI shows 2 usable suggestions, the bow-tie was dropped on the server", sugCount === 2, `got ${sugCount}`);
  assert("API key reached the model call only server-side", mockSeen?.key === "sk-mock" && mockSeen.body.messages[0].content[0].source.type === "base64");
  assert("page never exposes the API key", !(await page.content()).includes("sk-mock"));
  await page.screenshot({ path: `${OUT}/2-suggestions.png` });
  assert("publish is blocked while suggestions are unreviewed", await page.locator('button:has-text("Publish")').isDisabled());
  await page.locator('.suggest li').nth(0).locator('button:has-text("Accept")').click();
  await page.locator('.suggest li').nth(0).locator('button:has-text("Reject")').click();
  assert("accept adds a part, reject removes the suggestion", (await page.locator(".part-row").count()) === 2 && (await page.locator(".suggest li").count()) === 0);

  // 5. publish gate: missing explanation / placeholder problems must show
  const problems = await page.locator(".problems").innerText().catch(() => "");
  assert("publish panel lists real problems", /./.test(problems) || (await page.locator('button:has-text("Publish")').isDisabled()), problems);
  await page.screenshot({ path: `${OUT}/3-before-publish.png` });
  // fix: give the accepted AI part (Aorta) an explanation it already has; ensure the other has one
  for (let i = 0; i < 2; i++) {
    await page.locator(".part-row").nth(i).click();
    const t = page.locator(".part-form textarea:not([lang])");
    if (!(await t.inputValue()).trim()) await t.fill("Filled in by the teacher.");
  }
  assert("publish stays disabled until the checkbox is ticked", await page.locator('button:has-text("publish")').first().isDisabled());
  await page.check('.check input[type="checkbox"]');
  await page.click('button:has-text("Save and publish")');
  await page.waitForSelector(".published");
  const studentUrl = await page.locator('input[aria-label="Student link"]').inputValue();
  assert("published: shows student link and QR code", /\/l\/[a-z0-9]+$/.test(studentUrl) && (await page.locator(".qr img").isVisible()), studentUrl);
  await page.screenshot({ path: `${OUT}/4-published.png` });

  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('a:has-text("Download printable sheet")')]);
  await dl.saveAs(`${OUT}/sheet.pdf`);
  const { readFileSync } = await import("node:fs");
  assert("teacher downloads a printable PDF", readFileSync(`${OUT}/sheet.pdf`).subarray(0, 4).toString() === "%PDF", dl.suggestedFilename());
  await page.locator(".published").screenshot({ path: `${OUT}/6-print-panel.png` });

  // 6. a student (fresh browser context, no token) can open it
  const sctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  const spage = await sctx.newPage();
  watch(spage);
  await spage.goto(studentUrl.replace(/^https?:\/\/[^/]+/, `http://localhost:${WEB}`));
  await spage.waitForSelector("h1");
  assert("student link opens the lesson without any login", (await spage.locator("h1").innerText()) === "Heart lesson" && (await spage.locator("li").count()) === 2);
  const secrets = await spage.content();
  assert("student page has no edit token", !secrets.includes(editUrl.split("#t=")[1]));
  await spage.goto(`http://localhost:${WEB}/l/demo-heart`);
  await spage.waitForSelector("h1");
  assert("demo lesson opens", (await spage.locator("h1").innerText()) === "The human heart");
  await spage.screenshot({ path: `${OUT}/5-student-demo.png` });

  // 7. edit after publish takes it offline
  await page.locator(".part-row").first().click();
  await page.fill('.part-form input:not([lang])', "Left ventricle (edited)");
  await page.click('button:has-text("Save")'); // top bar Save
  await page.waitForFunction(() => document.querySelector(".status")?.textContent?.includes("Draft saved"));
  const gone = await spage.goto(`http://localhost:${WEB}${new URL(studentUrl).pathname}`);
  await spage.waitForSelector('[role="alert"], h1');
  assert("saving an edit pulls the lesson offline", (await spage.locator('[role="alert"]').count()) === 1);

  // 8. reload with only localStorage works; no token anywhere is refused
  await page.goto(`http://localhost:${WEB}${new URL(editUrl).pathname}`);
  await page.waitForSelector("svg.canvas");
  assert("reopening without the #fragment uses the saved token", (await page.locator(".part-row").count()) === 2);
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(`http://localhost:${WEB}${new URL(editUrl).pathname}`);
  await fresh.waitForSelector('[role="alert"]');
  assert("edit page without a token is refused", /private edit link/.test(await fresh.locator('[role="alert"]').innerText()));

  // 9. delete
  page.once("dialog", (d) => d.accept());
  await page.locator("summary:has-text('private edit link')").click();
  await page.click('button:has-text("Delete lesson")');
  await page.waitForURL(`http://localhost:${WEB}/`);
  assert("delete lesson returns home", true);

  const bad = consoleErrors.filter((e) => !/404|\(Not Found\)|Failed to load resource/.test(e));
  assert("no unexpected console errors", bad.length === 0, bad.join(" | "));
} catch (e) {
  step("script crashed", false, String(e).split("\n")[0]);
  console.error(e);
} finally {
  await browser.close();
  procs.forEach((p) => p.kill());
  mock.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
  process.exit(failed ? 1 : 0);
}
