import { readConfig, type Config } from "./config.js";
import { createApp } from "./app.js";
import { MemoryStore, type Store } from "./store.js";
import { createSupabaseStore } from "./supabase-store.js";

type Env = Record<string, string | undefined>;

export function createStore(config: Config, env: Env): Store {
  if (config.supabaseUrl && config.supabaseKey) {
    return createSupabaseStore(config.supabaseUrl, config.supabaseKey, config.bucket);
  }
  if (env.VERCEL) {
    // A memory store on a serverless host would silently lose every lesson. Fail loudly instead.
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set. Add them in the Vercel project settings.");
  }
  console.warn("[touchsketch] No Supabase config found: using the in-memory dev store. Lessons vanish when the server restarts.");
  return new MemoryStore();
}

export function createDefaultApp(env: Env) {
  const config = readConfig(env);
  return createApp({ store: createStore(config, env), config });
}
