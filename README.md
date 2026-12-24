# TouchSketch

**Live website:** [touchsketch.vercel.app](https://touchsketch.vercel.app/)

A teacher turns a textbook diagram into a link. A blind or low-vision student opens it on a phone,
drags a finger across the diagram and hears what each part is.

> Screen readers can tell a blind student what's in a diagram. TouchSketch lets them explore **where** everything is.

Teachers draw and check each part outline, then publish one student link. Nothing unchecked ever reaches a student.

## Who owns what

| | Teammate A (teacher side + backend) | Teammate B (student side) |
|---|---|---|
| Folders | `server/`, `api/`, `src/teacher/`, `supabase/`, `scripts/`, `e2e/` | `src/student/` |
| Shared (change only together) | `shared/schema.ts`, `shared/geometry.ts`, `shared/demo.ts`, `shared/braille.ts`, `shared/tactile.ts`, `src/lib/api.ts` | |

`src/student/StudentPage.tsx` is Teammate B's student experience. It uses `getLesson(id)`,
`findPartAt`, `viewBoxFor` and the three demo lessons. Read **`docs/API.md`** first: the coordinate,
z-order and Hindi fallback rules are short and easy to get wrong.

## Run it (no accounts, no keys needed)

```bash
npm install
npm run dev          # API on :8787 (in-memory store) + web on http://localhost:5173
```

Try the demos at `/l/demo-heart`, `/l/demo-plant-cell`, `/l/demo-physics`; make a lesson from the home page.
Without Supabase the API keeps lessons in memory, so they vanish on restart. That is fine for development.

Other commands: `npm run check` (typecheck + unit and API tests) · `npm run e2e` (real-browser test of the teacher flow and the student screen on a phone,
needs Chrome) · `npm run check:deploy` (runs the API
the way Vercel does) · `npm run build` · `npm run demo:svg` (redraw demo pictures).

## The printed version

The teacher publish panel downloads one `.brf` file: a compact Braille-cell map with a key for up to eight outlined parts. A Braille embosser raises the Braille dots. It also exports an `.stl` mesh with raised part regions for 3D printing. The BRF output is English Braille ASCII; check it with your embosser and a Braille reader before classroom use.

## Set up Supabase (database + pictures)

1. Create a project at supabase.com. In **SQL Editor**, paste and run `supabase/schema.sql`
   (creates two tables with Row Level Security on and no public policies, plus the `lesson-images` bucket limited to 2 MB PNG/JPEG).
2. **Project Settings → API**: copy the project URL and the **service_role** key into `.env` (copy `.env.example`).
   The service-role key is a server secret: never put it in client code, a `VITE_` variable, or git.
3. `npm run check:supabase` creates and deletes a throwaway lesson to prove the wiring works.

## Deploy to Vercel

1. Push to GitHub. Never commit `.env`.
2. Vercel → **Add New Project** → import the repo. Framework preset: Vite. Build command `npm run build`, output `dist`.
3. **Settings → Environment Variables**: add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_BUCKET`.
4. Deploy, then open `/api/health`. You want `{"ok":true,"store":"supabase",...}`.
   A `503 not_configured` means the Supabase variables are missing: on Vercel the server refuses to fall back to the in-memory store on purpose. Add them and redeploy.

`vercel.json` sends every `/api/*` request to `api/index.ts` (one Hono app) and everything else to the SPA.
Relative imports in `api/`, `server/` and `shared/` must end in `.js`, or the deployed API crashes; `npm run check:deploy` catches it.
**Do a skeleton deploy early** (this config could not be tested against a real Vercel account while it was written).

## How the safety rules are met

| Requirement | How |
|---|---|
| Keys stay on the server | Only `server/` reads the Supabase service-role key. The browser calls `/api/...`. |
| Only the teacher can change a lesson | A 256-bit random edit token travels in the private link's `#fragment` (never sent to servers) and in an `X-Edit-Token` header. The server stores only its SHA-256 and compares in constant time. |
| Limited uploads | 2 MB, PNG/JPEG identified from the real bytes (not the filename), 100–4000 px; per-IP create limit. Supabase also enforces size and type on the bucket. |

## Known limits (be honest about these in the demo)

* The Supabase store and the Vercel config are written and type-checked but have **not been run against a live account** from here.
  `npm run check:supabase` and an early deploy are how you confirm them.
* Hindi text in the demo lessons was written by us, not reviewed by a native speaker.
* The `.brf` and `.stl` files have not been tried on a real embosser or 3D printer, or checked by a braille reader. English only, uncontracted braille.
* The 3D model has raised shapes but no braille labels on it yet.
* No accounts: whoever loses a lesson's private edit link loses the ability to edit it. Abandoned drafts are never cleaned up.
* The editor is mouse/touch driven (with arrow-key nudging and a full parts list). A fully keyboard-only outlining mode is not built.
* No blind student has tested this. It follows accessibility guidance but is **unvalidated**; say so.
