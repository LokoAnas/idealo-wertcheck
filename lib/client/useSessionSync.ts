"use client";
import { useEffect, useRef, useState, type Dispatch } from "react";
import { fromSavedState, toSavedState, type Action, type FlowState } from "../flow/state";
import { ApiError, loadSessionState, saveSessionState, type SessionStateResponse } from "./api";

export type SyncStatus = "off" | "loading" | "ready" | "missing";

const SAVE_DELAY_MS = 600;

/**
 * Keeps a flow in step with the server-side session (EXTENSION_SPEC §4.6): loads what is saved
 * once, then saves every change. The panel and the website use the same session, so anything entered
 * in one shows in the other. Letter fields are never part of it.
 */
export function useSessionSync(opts: {
  sessionId?: string;
  state: FlowState;
  dispatch: Dispatch<Action>;
  /** called once with what the server has, so the caller can decide what to do next */
  onLoaded?: (res: SessionStateResponse) => void;
}) {
  const { sessionId, state, dispatch } = opts;
  const [status, setStatus] = useState<SyncStatus>(sessionId ? "loading" : "off");
  const [meta, setMeta] = useState<SessionStateResponse | undefined>();
  const lastSaved = useRef("");
  const onLoaded = useRef(opts.onLoaded);
  onLoaded.current = opts.onLoaded;

  // load once
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    setStatus("loading");
    loadSessionState(sessionId).then(
      (res) => {
        if (!alive) return;
        setMeta(res);
        if (res.state) {
          const partial = fromSavedState(res.state);
          dispatch({ type: "hydrate", state: { ...partial, sessionId } });
          lastSaved.current = JSON.stringify(res.state);
        } else {
          dispatch({ type: "hydrate", state: { sessionId } });
        }
        setStatus("ready");
        onLoaded.current?.(res);
      },
      (err) => {
        if (alive) setStatus(err instanceof ApiError && err.status === 404 ? "missing" : "missing");
      },
    );
    return () => {
      alive = false;
    };
  }, [sessionId, dispatch]);

  // save on change (debounced)
  useEffect(() => {
    if (!sessionId || status !== "ready") return;
    // nothing worth saving before extraction has produced something
    if (!state.baseLease && state.items.length === 0) return;
    const saved = toSavedState(state);
    const json = JSON.stringify(saved);
    if (json === lastSaved.current) return;
    const t = setTimeout(() => {
      lastSaved.current = json;
      void saveSessionState(sessionId, saved).catch(() => {
        lastSaved.current = ""; // try again on the next change
      });
    }, SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [sessionId, status, state]);

  return { status, meta };
}
