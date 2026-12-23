import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Lesson } from "../shared/schema.js";
import type { ImageInfo } from "./image.js";
import type { Store, StoredLesson } from "./store.js";

interface Row {
  id: string;
  title: string;
  image_url: string;
  width: number;
  height: number;
  language: Lesson["language"];
  published: boolean;
  parts: Lesson["parts"];
  edit_token_hash: string;
  checked_at: string | null;
  created_at: string;
}

const toRow = (r: StoredLesson): Row => ({
  id: r.lesson.id,
  title: r.lesson.title,
  image_url: r.lesson.imageUrl,
  width: r.lesson.width,
  height: r.lesson.height,
  language: r.lesson.language,
  published: r.lesson.published,
  parts: r.lesson.parts,
  edit_token_hash: r.editTokenHash,
  checked_at: r.checkedAt,
  created_at: r.createdAt,
});

const fromRow = (row: Row): StoredLesson => ({
  lesson: {
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    width: row.width,
    height: row.height,
    language: row.language,
    published: row.published,
    parts: row.parts ?? [],
  },
  editTokenHash: row.edit_token_hash,
  checkedAt: row.checked_at,
  createdAt: row.created_at,
});

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Supabase ${what} failed: ${res.error.message}`);
  return res.data;
}

/**
 * Uses the SERVICE ROLE key, which bypasses Row Level Security. That is safe only because
 * this code runs on the server and the key never reaches the browser. The tables have RLS
 * enabled with no policies, so the public anon key can read nothing.
 */
export function createSupabaseStore(url: string, serviceKey: string, bucket: string): Store {
  const sb: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const nameOf = (lesson: Lesson) => decodeURIComponent((lesson.imageUrl.split("?")[0].split("/").pop() ?? ""));

  return {
    kind: "supabase",
    async saveImage(lessonId, bytes, info: ImageInfo) {
      const path = `${lessonId}.${info.ext}`;
      const { error } = await sb.storage.from(bucket).upload(path, bytes, { contentType: info.mediaType, upsert: true });
      if (error) throw new Error(`Supabase image upload failed: ${error.message}`);
      return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    },
    async loadImage(lesson) {
      const { data, error } = await sb.storage.from(bucket).download(nameOf(lesson));
      if (error || !data) return null;
      return { bytes: new Uint8Array(await data.arrayBuffer()), mediaType: data.type || "image/jpeg" };
    },
    async deleteImage(lesson) {
      await sb.storage.from(bucket).remove([nameOf(lesson)]);
    },
    async createLesson(rec) {
      check(await sb.from("lessons").insert(toRow(rec)), "insert");
    },
    async getLesson(id) {
      const row = check(await sb.from("lessons").select("*").eq("id", id).maybeSingle(), "select");
      return row ? fromRow(row as Row) : null;
    },
    async putLesson(rec) {
      const { id: _id, created_at: _c, ...patch } = toRow(rec);
      check(await sb.from("lessons").update(patch).eq("id", rec.lesson.id), "update");
    },
    async deleteLesson(id) {
      check(await sb.from("lessons").delete().eq("id", id), "delete");
    },
    async recordUsage(kind, key) {
      check(await sb.from("usage").insert({ kind, key }), "usage insert");
    },
    async countUsage(kind, key, sinceMs) {
      const since = new Date(Date.now() - sinceMs).toISOString();
      const res = await sb.from("usage").select("id", { count: "exact", head: true }).eq("kind", kind).eq("key", key).gte("created_at", since);
      if (res.error) throw new Error(`Supabase usage count failed: ${res.error.message}`);
      return res.count ?? 0;
    },
  };
}
