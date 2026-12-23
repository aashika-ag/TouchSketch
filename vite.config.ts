import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev the API runs separately (npm run dev:api, port 8787) and Vite proxies /api to it,
// so the browser only ever talks to one origin. In production Vercel serves both.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": process.env.API_URL ?? "http://localhost:8787" },
  },
});
