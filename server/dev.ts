import { serve } from "@hono/node-server";
import { createDefaultApp } from "./factory.js";

try {
  process.loadEnvFile(".env");
} catch {
  /* no .env: fine, everything has a default */
}

const port = Number(process.env.PORT) || 8787;
const app = createDefaultApp(process.env);
serve({ fetch: app.fetch, port }, () => console.log(`API on http://localhost:${port}/api/health`));
