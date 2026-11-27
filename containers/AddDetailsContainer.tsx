"use client";
import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { AddDetailsScreen } from "@/components/AddDetailsScreen";
import { useI18n } from "@/components/i18n";
import { EXAMPLE_TEXT } from "@/lib/example";
import { ApiError, extract, removeUploadedFile, uploadFiles } from "@/lib/client/api";
import type { Action, FileEntry, FlowState, Stage } from "@/lib/flow/state";

const ACCEPT = ".jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.pdf,.docx,.txt,.md,image/*";

/** Which loading stage to show first (DESIGN_BRIEF §4). */
function stageFor(files: FileEntry[]): Stage {
  const ok = files.filter((f) => f.status === "ok");
  const images = ok.filter((f) => f.kind === "image").length;
  if (images > 0) return { kind: "photos", n: images };
  if (ok.some((f) => f.kind === "pdf" || f.kind === "docx")) return { kind: "lease" };
  return { kind: "text" };
}

export function AddDetailsContainer({ state, dispatch }: { state: FlowState; dispatch: Dispatch<Action> }) {
  const { t, tp } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      const files = Array.from(list);
      if (files.length === 0) return;
      const keys = files.map((_, i) => `pending-${Date.now()}-${i}`);
      dispatch({ type: "files_adding", entries: files.map((f, i) => ({ key: keys[i], name: f.name, status: "reading" })) });
      try {
        const res = await uploadFiles(files, state.sessionId);
        const known = new Set(state.files.map((f) => f.serverId).filter(Boolean));
        const accepted: FileEntry[] = res.files
          .filter((f) => !known.has(f.id))
          .map((f) => ({ key: f.id, name: f.originalName, status: "ok", serverId: f.id, kind: f.kind, message: f.warnings[0] }));
        const rejected: FileEntry[] = res.rejected.map((r, i) => ({ key: `rejected-${Date.now()}-${i}`, name: r.name, status: "error", message: r.reason }));
        dispatch({ type: "files_resolved", keys, sessionId: res.sessionId, files: [...accepted, ...rejected] });
      } catch (err) {
        dispatch({ type: "files_failed", keys, message: err instanceof ApiError ? err.message : "Upload failed. Try again." });
      }
    },
    [dispatch, state.sessionId, state.files],
  );

  const submit = useCallback(async () => {
    timers.current.forEach(clearTimeout);
    dispatch({ type: "extract_start", stage: stageFor(state.files) });
    timers.current = [setTimeout(() => dispatch({ type: "extract_stage", stage: { kind: "merging" } }), 6000)];
    const hasFiles = state.files.some((f) => f.status === "ok");
    try {
      const res = await extract({
        sessionId: hasFiles ? state.sessionId : undefined,
        pastedText: state.text.trim() || undefined,
      });
      dispatch({ type: "extract_ok", sessionId: res.sessionId, lease: res.lease, items: res.items, warnings: res.warnings });
    } catch (err) {
      dispatch({
        type: "extract_failed",
        error: {
          titleKey:
            err instanceof ApiError
              ? err.code === "missing_api_key"
                ? "err.aiKey"
                : err.code === "model_not_configured"
                  ? "err.aiSetup"
                  : err.code === "rate_limited"
                    ? "err.busy"
                    : "err.read"
              : "err.read",
          message: err instanceof ApiError ? err.message : "Something went wrong. Try again.",
        },
      });
    } finally {
      timers.current.forEach(clearTimeout);
    }
  }, [dispatch, state.files, state.text, state.sessionId]);

  const busy = state.files.some((f) => f.status === "reading");
  const canSubmit = !busy && (state.files.some((f) => f.status === "ok") || state.text.trim().length > 0);

  return (
    <>
      <input ref={fileInput} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
      <AddDetailsScreen
        files={state.files.map(({ name, status, message }) => ({ name, status, message }))}
        text={state.text}
        loading={state.extracting}
        stage={
          state.stage
            ? state.stage.kind === "photos"
              ? tp("stage.photos", state.stage.n)
              : t(`stage.${state.stage.kind}`)
            : undefined
        }
        error={
          state.extractError
            ? {
                title: state.extractError.titleKey ? t(state.extractError.titleKey) : undefined,
                message: state.extractError.message,
                actionLabel: t("err.retry"),
              }
            : undefined
        }
        canSubmit={canSubmit}
        onChoose={() => fileInput.current?.click()}
        onCamera={() => cameraInput.current?.click()}
        onFiles={(l) => void addFiles(l)}
        onRemoveFile={(i) => {
          const f = state.files[i];
          if (f?.serverId && state.sessionId) void removeUploadedFile(state.sessionId, f.serverId).catch(() => {});
          if (f) dispatch({ type: "file_removed", key: f.key });
        }}
        onText={(text) => dispatch({ type: "text", text })}
        onSubmit={() => void submit()}
        onExample={() => dispatch({ type: "text", text: EXAMPLE_TEXT })}
        onRetry={() => void submit()}
      />
    </>
  );
}
