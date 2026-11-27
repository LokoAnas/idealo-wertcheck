"use client";
import { useCallback, useEffect, useState } from "react";

// Light / dark choice. One setting for every page: the website, the extension panel and the extension's own
// UI. Stored locally (instant, no flash), on the server (shared across the website and the panel) and, when
// the page is framed by the extension, sent up to it.

export type Theme = "light" | "dark";
const KEY = "wertcheck.theme";
export const THEME_MESSAGE = "wertcheck-theme";

const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

function stored(): Theme | undefined {
  try {
    const v = localStorage.getItem(KEY);
    return isTheme(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Light unless the user chose dark with the toggle: the OS setting is deliberately not followed. */
const DEFAULT_THEME: Theme = "light";

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function remember(theme: Theme, tell: boolean): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // private mode: the server copy still keeps it
  }
  if (!tell) return;
  void fetch("/api/preferences", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ theme }) }).catch(() => undefined);
  if (window.parent !== window) window.parent.postMessage({ type: THEME_MESSAGE, theme }, "*");
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const local = stored();
    const now = (document.documentElement.dataset.theme as Theme | undefined) ?? local ?? DEFAULT_THEME;
    setTheme(now);
    applyTheme(now);
    // The server copy decides when this browser context has no choice of its own (e.g. the panel, whose
    // storage is separate from the website's) or another page changed it meanwhile.
    let cancelled = false;
    void fetch("/api/preferences")
      .then((r) => (r.ok ? r.json() : undefined))
      .then((p: { theme?: unknown } | undefined) => {
        if (cancelled || !p || !isTheme(p.theme) || p.theme === now) return;
        setTheme(p.theme);
        applyTheme(p.theme);
        remember(p.theme, false);
      })
      .catch(() => undefined);
    // another tab of the website changed it
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && isTheme(e.newValue)) {
        setTheme(e.newValue);
        applyTheme(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = (document.documentElement.dataset.theme as Theme) === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    remember(next, true);
  }, []);

  return [theme, toggle];
}

/** Runs before the first paint (inline in <head>) so a saved choice never flashes the other theme. */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}}catch(e){}`;
