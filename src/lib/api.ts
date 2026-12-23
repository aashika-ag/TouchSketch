// Browser-side client for the API. Teammate B only needs `getLesson`.
import {
  EDIT_TOKEN_HEADER,
  type ApiErrorBody,
  type CreateLessonResponse,
  type Language,
  type Lesson,
  type LessonResponse,
  type Part,
  type UpdateLessonBody,
} from "../../shared/schema";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public issues: string[] = []) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set(EDIT_TOKEN_HEADER, token);
  if (typeof init.body === "string") headers.set("content-type", "application/json");
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "network", "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? "error", body?.message ?? `Request failed (${res.status}).`, body?.issues ?? []);
  }
  return body as T;
}

/** Public: a published lesson (or a demo-* lesson). Throws ApiError(404) otherwise. */
export const getLesson = async (id: string): Promise<Lesson> =>
  (await request<LessonResponse>(`/lessons/${encodeURIComponent(id)}`)).lesson;

export const createLesson = (image: Blob, title: string, language: Language) => {
  const form = new FormData();
  form.set("image", image, "diagram");
  form.set("title", title);
  form.set("language", language);
  return request<CreateLessonResponse>("/lessons", { method: "POST", body: form });
};

export const getDraft = async (id: string, token: string): Promise<Lesson> =>
  (await request<LessonResponse>(`/lessons/${id}/edit`, {}, token)).lesson;

export const saveLesson = async (id: string, token: string, body: UpdateLessonBody): Promise<Lesson> =>
  (await request<LessonResponse>(`/lessons/${id}`, { method: "PUT", body: JSON.stringify(body) }, token)).lesson;

export const publishLesson = async (id: string, token: string): Promise<Lesson> =>
  (await request<LessonResponse>(`/lessons/${id}/publish`, { method: "POST", body: JSON.stringify({ checked: true }) }, token)).lesson;

export const unpublishLesson = async (id: string, token: string): Promise<Lesson> =>
  (await request<LessonResponse>(`/lessons/${id}/unpublish`, { method: "POST" }, token)).lesson;

export const deleteLesson = (id: string, token: string) => request<void>(`/lessons/${id}`, { method: "DELETE" }, token);

export type { Part };

export function describeError(e: unknown): string {
  if (e instanceof ApiError) return e.issues.length ? `${e.message} ${e.issues.join(" ")}` : e.message;
  return e instanceof Error ? e.message : "Something went wrong.";
}
