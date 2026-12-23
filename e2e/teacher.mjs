// End-to-end check of the teacher flow in a real browser, against a real API process
// (in-memory store), then the student view on a phone-sized touchscreen. No keys or network needed.
// Run: npm run e2e   (needs Chrome; set CHROME_PATH if it is not at /usr/bin/google-chrome)
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

const API = 8788, WEB = 5174;
const OUT = process.env.E2E_OUT ?? "/tmp/e2e";
mkdirSync(OUT, { recursive: true });
const results = [];
const step = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const assert = (name, cond, detail) => step(name, !!cond, cond ? "" : detail);

// ---- servers --------------------------------------------------------------------------
const procs = [];
const start = (cmd, args, env) => {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: "ignore" });
  procs.push(p);
};
start("npx", ["tsx", "server/dev.ts"], { PORT: String(API), SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" });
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
  await page.click('.home-main-button');
  await page.waitForURL(`http://localhost:${WEB}/create`);
  await page.setInputFiles('input[type="file"]', `${OUT}/heart.png`);
  await page.fill('.home-create-form input[maxlength]', "Heart lesson");
  await page.click('.home-create-button');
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

  // 4. a second part
  await page.click('button:has-text("Add part")');
  for (const pt of [[14, 56], [46, 56], [46, 80], [14, 80], [14, 56]]) { const [x, y] = at(pt); await page.mouse.click(x, y); }
  await page.waitForFunction(() => document.querySelectorAll(".part-row").length === 2);

  // 5. publish gate: missing explanation / placeholder problems must show
  const problems = await page.locator(".problems").innerText().catch(() => "");
  assert("publish panel lists real problems", /./.test(problems) || (await page.locator('button:has-text("Publish")').isDisabled()), problems);
  await page.screenshot({ path: `${OUT}/3-before-publish.png` });
  for (let i = 0; i < 2; i++) {
    await page.locator(".part-row").nth(i).click();
    const n = page.locator(".part-form input:not([lang])").first();
    if (/^part \d+$/i.test(await n.inputValue())) await n.fill("Right ventricle");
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

  const { readFileSync } = await import("node:fs");
  const [brf] = await Promise.all([page.waitForEvent("download"), page.click('a:has-text("(.brf)")')]);
  await brf.saveAs(`${OUT}/sheet.brf`);
  const brfText = readFileSync(`${OUT}/sheet.brf`, "latin1");
  assert("Braille file saves as .brf and is not a PDF", brf.suggestedFilename().endsWith(".brf") && brfText.startsWith("heart lesson") && !brfText.includes("%PDF"), brf.suggestedFilename());
  const [stl] = await Promise.all([page.waitForEvent("download"), page.click('button:has-text("(.stl)")')]);
  await stl.saveAs(`${OUT}/model.stl`);
  assert("3D model saves as .stl", stl.suggestedFilename().endsWith(".stl") && readFileSync(`${OUT}/model.stl`, "latin1").startsWith("solid "), stl.suggestedFilename());

  // 6. a student (fresh browser context, no token) can open it
  const sctx = await browser.newContext({ viewport: { width: 400, height: 800 } });
  const spage = await sctx.newPage();
  watch(spage);
  await spage.goto(studentUrl.replace(/^https?:\/\/[^/]+/, `http://localhost:${WEB}`));
  await spage.waitForSelector("h1");
  assert("student link opens the lesson without any login", /heart lesson/i.test(await spage.locator("h1").innerText()) && (await spage.locator("svg.student-diagram polygon").count()) === 2);
  const secrets = await spage.content();
  assert("student page has no edit token", !secrets.includes(editUrl.split("#t=")[1]));

  // 6b. the student screen, on a phone with a real touchscreen. Speech is recorded, not played.
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await pctx.addInitScript(() => {
    window.said = [];
    speechSynthesis.speak = (u) => window.said.push({ text: u.text, lang: u.lang });
  });
  const phone = await pctx.newPage();
  watch(phone);
  await phone.goto(`http://localhost:${WEB}/l/demo-heart`);
  await phone.waitForSelector("svg.student-diagram");
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: `${OUT}/5-student-phone.png` });
  assert("phone: page does not scroll sideways", await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const startBtn = await phone.locator(".student-start").boundingBox();
  assert("phone: Start is visible without scrolling", startBtn.y + startBtn.height <= 844, `bottom at ${Math.round(startBtn.y + startBtn.height)}px of 844`);
  await phone.locator(".student-start").tap();
  assert("phone: Start speaks an instruction", (await phone.evaluate(() => window.said.length)) === 1);
  await phone.locator("svg.student-diagram").scrollIntoViewIfNeeded();
  const cdp = await pctx.newCDPSession(phone);
  const pb = await phone.locator("svg.student-diagram").boundingBox();
  const px = ([x, y]) => ({ x: pb.x + (x / 100) * pb.width, y: pb.y + (y / 100) * pb.height });
  const touch = (type, pt) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pt ? [px(pt)] : [] });
  const said = () => phone.evaluate(() => window.said.splice(0).map((s) => s.text));
  await said();
  const scroll0 = await phone.evaluate(() => scrollY);
  await touch("touchStart", [30, 44]);
  for (let y = 45; y <= 75; y += 1.5) await touch("touchMove", [30, y]);
  await touch("touchEnd");
  const dragged = await said();
  assert("phone: dragging says each part once, in order", JSON.stringify(dragged) === JSON.stringify(["Right atrium", "Right ventricle"]), JSON.stringify(dragged));
  assert("phone: dragging does not scroll the page", (await phone.evaluate(() => scrollY)) === scroll0);
  assert("phone: diagram fills most of the screen width", pb.width >= 300, `${Math.round(pb.width)}px of 390`);
  assert("phone: nothing covers the diagram after a touch", await phone.evaluate(() => {
    const svg = document.querySelector("svg.student-diagram"), r = svg.getBoundingClientRect();
    for (let x = 0.05; x < 1; x += 0.1) for (let y = 0.05; y < 1; y += 0.1) if (!svg.contains(document.elementFromPoint(r.left + x * r.width, r.top + y * r.height))) return false;
    return true;
  }));
  await phone.waitForTimeout(700);
  for (let i = 0; i < 2; i++) { await touch("touchStart", [70, 75]); await touch("touchEnd"); }
  const tapped = await said();
  assert("phone: double-tap says the explanation", /strongest chamber/.test(tapped.at(-1) ?? ""), JSON.stringify(tapped));
  await phone.locator(".student-lang").tap();
  await phone.waitForTimeout(700);
  await touch("touchStart", [30, 70]); await touch("touchEnd");
  const hi = await phone.evaluate(() => window.said.splice(0));
  assert("phone: Hindi speaks Hindi text with a Hindi voice", hi[0]?.lang === "hi-IN" && /[\u0900-\u097F]/.test(hi[0].text), JSON.stringify(hi));
  await phone.locator(".student-list-heading").tap();
  assert("phone: parts list works as the screen-reader route", (await phone.locator(".student-list-grid button").count()) === 7);
  await phone.screenshot({ path: `${OUT}/6-student-phone-full.png`, fullPage: true });
  await pctx.close();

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
  await page.click('button:has-text("Delete this lesson")');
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
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
  process.exit(failed ? 1 : 0);
}
