# TouchSketch API contract

Types live in `shared/schema.ts`. The browser client is `src/lib/api.ts`; API requests use the same origin under `/api`.

## Student side

`GET /api/lessons/:id` returns a published lesson or one of the built-in demos. Draft, deleted, and unknown lessons return `404`. Image URLs are demo SVG paths or uploaded image URLs.

`GET /api/lessons/:id/print.brf` downloads a one-sheet Braille ASCII map and part-name key for published lessons and demos. It returns `422 not_printable` for unsupported characters or more than eight parts.

## Teacher side

Teacher changes require the private `X-Edit-Token` from the secret edit link.

| Method & path | Body | Result |
|---|---|---|
| `POST /api/lessons` | multipart image (PNG/JPEG, ≤ 2 MB), title, optional language | `201 { lesson, editToken }` |
| `GET /api/lessons/:id/edit` | – | Draft lesson |
| `PUT /api/lessons/:id` | title, language, or parts | Saves and unpublishes |
| `POST /api/lessons/:id/publish` | `{ "checked": true }` | Publishes a valid lesson |
| `POST /api/lessons/:id/unpublish` | – | Takes lesson offline |
| `DELETE /api/lessons/:id` | – | Deletes lesson and image |

A lesson needs at least one named part with an explanation and a valid polygon inside the image. Parts cannot cross themselves or be tiny; names must be distinct. Every edit takes the lesson offline until it is checked and published again.

Errors use `{ error, message, issues? }`. Image uploads are limited to 2 MB and 100–4000 px per side. Creation is limited per client IP.

## Coordinates and language

`x` runs 0–100 across the image width. `y` uses the same scale and runs to `100 * height / width`. Later parts sit on top. Empty Hindi labels fall back to the English name or explanation; students can toggle language.
