import { invoke } from "@tauri-apps/api/core";
import type { ThemePreference } from "./types";

type Resolved = "light" | "dark";

const LINUX_POLL_MS = 5_000;

/** Asks the Rust side for the desktop theme. Returns "unknown" on Windows (there the webview knows it). */
async function nativeSystemTheme(): Promise<Resolved | "unknown"> {
  try {
    return await invoke<Resolved | "unknown">("system_theme");
  } catch {
    return "unknown";
  }
}

function apply(theme: Resolved, onChange?: (theme: Resolved) => void): void {
  const root = document.documentElement;
  if (root.dataset.theme !== theme) {
    root.dataset.theme = theme;
    onChange?.(theme);
  }
}

/**
 * Keeps `<html data-theme>` in sync with the preference. "system" follows the OS:
 * on Windows via prefers-color-scheme of WebView2, on Linux (Cinnamon) via the Rust command,
 * polled because GTK/portal changes do not reach WebKitGTK reliably.
 * Returns a function that stops watching.
 */
export function watchTheme(preference: ThemePreference, onChange?: (theme: Resolved) => void): () => void {
  if (preference !== "system") {
    apply(preference, onChange);
    return () => {};
  }

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let useNative = false;

  const fromMedia = () => {
    if (!useNative && !stopped) apply(media.matches ? "dark" : "light", onChange);
  };
  media.addEventListener("change", fromMedia);
  fromMedia();

  const poll = async () => {
    const native = await nativeSystemTheme();
    if (stopped) return;
    if (native === "unknown") {
      useNative = false;
      fromMedia();
      if (timer) clearInterval(timer);
      timer = undefined;
      return;
    }
    useNative = true;
    apply(native, onChange);
  };
  void poll().then(() => {
    if (useNative && !stopped) timer = setInterval(poll, LINUX_POLL_MS);
  });

  return () => {
    stopped = true;
    media.removeEventListener("change", fromMedia);
    if (timer) clearInterval(timer);
  };
}

export function isDark(): boolean {
  return document.documentElement.dataset.theme === "dark";
}
