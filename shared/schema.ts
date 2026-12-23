/**
 * THE CONTRACT. Both teammates import types from here; nobody edits this file
 * without telling the other (it is the only thing that can break both sides at once).
 *
 * COORDINATE SYSTEM (read this twice):
 *   x runs 0..100 across the image width.
 *   y uses the SAME scale, so shapes keep their proportions:
 *   y runs 0..yMax where yMax = 100 * height / width.
 *   Render with <svg viewBox="0 0 100 {yMax}"> and no other transform.
 *
 * Z-ORDER: later parts in `parts[]` sit on top. Hit-testing must check parts
 * from the END of the array backwards (use findPartAt in geometry.ts).
 *
 * Empty string means "not provided" for nameHi / infoHi. Fall back to name / info.
 */
import { z } from "zod";

export const LANGUAGES = ["en", "hi"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LIMITS = {
  TITLE_MAX: 80,
  NAME_MAX: 60,
  INFO_MAX: 240,
  PARTS_RECOMMENDED_MAX: 8,
  PARTS_MAX: 12,
  POINTS_MIN: 3,
  POINTS_MAX: 60,
  IMAGE_MAX_BYTES: 2 * 1024 * 1024,
  IMAGE_MAX_SIDE_PX: 4000,
  MIN_POLYGON_AREA: 0.5, // in x-units squared (the whole image is 10 000)
} as const;

export const PointSchema = z.tuple([z.number().finite(), z.number().finite()]);
export type Point = z.infer<typeof PointSchema>;

export const PartSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1, "Every part needs a name").max(LIMITS.NAME_MAX),
  info: z.string().trim().max(LIMITS.INFO_MAX).default(""),
  nameHi: z.string().trim().max(LIMITS.NAME_MAX).default(""),
  infoHi: z.string().trim().max(LIMITS.INFO_MAX).default(""),
  points: z.array(PointSchema).min(LIMITS.POINTS_MIN).max(LIMITS.POINTS_MAX),
});
export type Part = z.infer<typeof PartSchema>;

export const LessonSchema = z.object({
  id: z.string(),
  title: z.string().trim().min(1).max(LIMITS.TITLE_MAX),
  imageUrl: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  language: z.enum(LANGUAGES),
  published: z.boolean(),
  parts: z.array(PartSchema).max(LIMITS.PARTS_MAX),
});
export type Lesson = z.infer<typeof LessonSchema>;

// ---- Request / response bodies -------------------------------------------------

export const UpdateLessonSchema = z
  .object({
    title: LessonSchema.shape.title,
    language: LessonSchema.shape.language,
    parts: LessonSchema.shape.parts,
  })
  .partial()
  .strict();
export type UpdateLessonBody = z.infer<typeof UpdateLessonSchema>;

export const PublishSchema = z.object({ checked: z.literal(true) }).strict();

export interface CreateLessonResponse {
  lesson: Lesson;
  /** Shown exactly once. The server only keeps a hash. */
  editToken: string;
}
export interface LessonResponse {
  lesson: Lesson;
}
export interface ApiErrorBody {
  error: string; // machine-readable code
  message: string; // human-readable
  issues?: string[];
}
export const EDIT_TOKEN_HEADER = "x-edit-token";
