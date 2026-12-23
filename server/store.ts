import type { Lesson } from "../shared/schema.js";
import type { ImageInfo } from "./image.js";

export interface StoredLesson {
  lesson: Lesson;
  /** sha256 of the secret edit token. The token itself is never stored. */
  editTokenHash: string;
  /** When the teacher last ticked "I have checked this" and published. */
  checkedAt: string | null;
  createdAt: string;
}

export interface StoredImage {
  bytes: Uint8Array;
  mediaType: string;
}

/** Everything the API needs from persistence. Two implementations: memory and Supabase. */
export interface Store {
  readonly kind: "memory" | "supabase";
  /** Saves the picture and returns the URL browsers should load it from. */
  saveImage(lessonId: string, bytes: Uint8Array, info: ImageInfo): Promise<string>;
  loadImage(lesson: Lesson): Promise<StoredImage | null>;
  deleteImage(lesson: Lesson): Promise<void>;
  createLesson(rec: StoredLesson): Promise<void>;
  getLesson(id: string): Promise<StoredLesson | null>;
  putLesson(rec: StoredLesson): Promise<void>;
  deleteLesson(id: string): Promise<void>;
  recordUsage(kind: string, key: string): Promise<void>;
  countUsage(kind: string, key: string, sinceMs: number): Promise<number>;
}

export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private lessons = new Map<string, StoredLesson>();
  private images = new Map<string, StoredImage>();
  private usage: { kind: string; key: string; at: number }[] = [];
  constructor(private now: () => number = Date.now) {}

  async saveImage(lessonId: string, bytes: Uint8Array, info: ImageInfo) {
    const name = `${lessonId}.${info.ext}`;
    this.images.set(name, { bytes, mediaType: info.mediaType });
    return `/api/dev-images/${name}`;
  }
  getImageByName(name: string) {
    return this.images.get(name) ?? null;
  }
  async loadImage(lesson: Lesson) {
    return this.images.get(lesson.imageUrl.split("/").pop() ?? "") ?? null;
  }
  async deleteImage(lesson: Lesson) {
    this.images.delete(lesson.imageUrl.split("/").pop() ?? "");
  }
  async createLesson(rec: StoredLesson) {
    this.lessons.set(rec.lesson.id, structuredClone(rec));
  }
  async getLesson(id: string) {
    const r = this.lessons.get(id);
    return r ? structuredClone(r) : null;
  }
  async putLesson(rec: StoredLesson) {
    this.lessons.set(rec.lesson.id, structuredClone(rec));
  }
  async deleteLesson(id: string) {
    this.lessons.delete(id);
  }
  async recordUsage(kind: string, key: string) {
    this.usage.push({ kind, key, at: this.now() });
  }
  async countUsage(kind: string, key: string, sinceMs: number) {
    const cutoff = this.now() - sinceMs;
    return this.usage.filter((u) => u.kind === kind && u.key === key && u.at >= cutoff).length;
  }
}
