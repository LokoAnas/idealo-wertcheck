import type { HealthResponse } from "@/app/api/health/route";
import type { ExtractResponse } from "@/app/api/extract/route";
import type { UploadResponse } from "@/app/api/upload/route";
import type { ListingContext } from "../listing/decide";
import type { SessionState } from "../session/schema";
import type { AnalysisResult } from "../types";

// Browser-side wrappers around the API routes. Containers call these; presentational
// components never do. Errors carry the plain-words message the API already wrote.

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, "network", "The app server didn't respond. Check that it is still running, then try again.");
  }
  if (!res.ok) {
    let code = "http_" + res.status;
    let message = "Something went wrong. Try again.";
    try {
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // keep defaults
    }
    throw new ApiError(res.status, code, message);
  }
  return (await res.json()) as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export function uploadFiles(files: File[], sessionId?: string): Promise<UploadResponse> {
  const fd = new FormData();
  for (const f of files) fd.append("files", f);
  if (sessionId) fd.append("sessionId", sessionId);
  return request("/api/upload", { method: "POST", body: fd });
}

export function removeUploadedFile(sessionId: string, fileId: string): Promise<unknown> {
  return request(`/api/upload?sessionId=${encodeURIComponent(sessionId)}&fileId=${encodeURIComponent(fileId)}`, {
    method: "DELETE",
  });
}

export function extract(body: { sessionId?: string; pastedText?: string }): Promise<ExtractResponse> {
  return request("/api/extract", json(body));
}

export function recalculate(result: AnalysisResult): Promise<AnalysisResult> {
  return request("/api/recalculate", json(result));
}

export function deleteSession(sessionId: string): Promise<unknown> {
  return request(`/api/session?sessionId=${encodeURIComponent(sessionId)}`, { method: "DELETE" });
}

export function fetchHealth(): Promise<HealthResponse> {
  return request("/api/health");
}

export const priceRequestInit = json;

export type SessionStateResponse = {
  state: SessionState | null;
  updatedAt: number | null;
  listing: { title: string; url: string; source: string; extractedAt: string } | null;
  context: ListingContext | null;
  files: { id: string; kind: string; originalName: string; mimeType: string; warnings: string[] }[];
  persistent: boolean;
  createdAt: number;
};

/** The saved flow of a session (shared by the website and the extension panel). */
export function loadSessionState(sessionId: string): Promise<SessionStateResponse> {
  return request(`/api/session/${encodeURIComponent(sessionId)}/state`);
}

export function saveSessionState(sessionId: string, state: SessionState): Promise<unknown> {
  return request(`/api/session/${encodeURIComponent(sessionId)}/state`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(state),
  });
}
