export interface Config {
  supabaseUrl?: string;
  supabaseKey?: string;
  bucket: string;
  /** Address printed in QR codes. Empty = whatever address the request came in on. */
  publicUrl?: string;
  createPerIpPerHour: number;
}

type Env = Record<string, string | undefined>;

export function readConfig(env: Env): Config {
  return {
    supabaseUrl: env.SUPABASE_URL || undefined,
    supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    publicUrl: env.PUBLIC_URL?.replace(/\/+$/, "") || undefined,
    bucket: env.SUPABASE_BUCKET || "lesson-images",
    createPerIpPerHour: Math.max(0, Number(env.CREATE_PER_IP_PER_HOUR) || 10),
  };
}
