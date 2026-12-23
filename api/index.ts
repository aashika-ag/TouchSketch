// Vercel entry point. vercel.json rewrites every /api/* request here and Hono does the routing.
// NOTE: relative imports in api/, server/ and shared/ must end in ".js" (see scripts/check-deploy.mjs).
import { createDefaultApp } from "../server/factory.js";

type Handler = (req: Request) => Response | Promise<Response>;

function build(): Handler {
  try {
    const app = createDefaultApp(process.env);
    return (req) => app.fetch(req);
  } catch (e) {
    // Bad configuration: say so on every request instead of an opaque platform crash page.
    const message = e instanceof Error ? e.message : "The server is not configured.";
    console.error("[api] not configured:", message);
    return () => Response.json({ error: "not_configured", message }, { status: 503 });
  }
}

export default { fetch: build() };
