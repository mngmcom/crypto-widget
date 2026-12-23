<script lang="ts">
  import { Channel, invoke } from "@tauri-apps/api/core";
  import { listen, type UnlistenFn } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { onDestroy, onMount } from "svelte";
  import { formatMegabytes } from "../lib/format";
  import { setLanguage, t } from "../lib/i18n.svelte";
  import { loadSettings, onSettingChanged } from "../lib/settings";
  import { watchTheme } from "../lib/theme";
  import type { ThemePreference } from "../lib/types";

  /** Mirrors `UpdateInfo` and `InstallEvent` in src-tauri/src/update.rs. */
  interface UpdateInfo {
    version: string;
    currentVersion: string;
    installable: boolean;
  }
  type InstallEvent =
    | { event: "progress"; downloaded: number; total: number | null }
    | { event: "installing" }
    | { event: "failed"; message: string };

  type Phase = "checking" | "latest" | "available" | "downloading" | "installing" | "checkFailed" | "installFailed";

  const RELEASES_PAGE = "github.com/mngmcom/crypto-widget/releases";

  let ready = $state(false);
  let phase = $state<Phase>("checking");
  let info = $state<UpdateInfo | null>(null);
  let downloaded = $state(0);
  let total = $state<number | null>(null);
  let errorText = $state("");

  let stopTheme: () => void = () => {};
  const unlisteners: UnlistenFn[] = [];

  async function check(): Promise<void> {
    if (phase === "downloading" || phase === "installing") return;
    phase = "checking";
    try {
      info = await invoke<UpdateInfo | null>("check_for_update");
      phase = info ? "available" : "latest";
    } catch (error) {
      errorText = String(error);
      phase = "checkFailed";
    }
  }

  async function install(): Promise<void> {
    phase = "downloading";
    downloaded = 0;
    total = null;
    const onEvent = new Channel<InstallEvent>((message) => {
      if (message.event === "progress") {
        downloaded = message.downloaded;
        total = message.total;
      } else if (message.event === "installing") {
        phase = "installing";
      } else {
        errorText = message.message;
        phase = "installFailed";
      }
    });
    try {
      await invoke("install_update", { onEvent });
    } catch (error) {
      errorText = String(error);
      phase = "installFailed";
    }
  }

  /** Closing the window also cancels a running download (see update.rs). */
  function close(): void {
    void getCurrentWindow().close();
  }

  function applyTheme(preference: ThemePreference): void {
    stopTheme();
    void getCurrentWindow()
      .setTheme(preference === "system" ? null : preference)
      .catch(() => {});
    stopTheme = watchTheme(preference);
  }

  onMount(async () => {
    const settings = await loadSettings();
    setLanguage(settings.language);
    applyTheme(settings.theme);
    ready = true;
    void check();
    unlisteners.push(
      await onSettingChanged((key, value) => {
        if (key === "language") setLanguage(value as typeof settings.language);
        if (key === "theme") applyTheme(value as ThemePreference);
      }),
      await listen("update-check-requested", () => void check()),
    );
  });

  onDestroy(() => {
    stopTheme();
    unlisteners.forEach((unlisten) => unlisten());
  });
</script>

{#if ready}
  <main class="page">
    <div class="text" aria-live="polite">
      {#if phase === "checking"}
        <h1>{t("update.checking")}</h1>
      {:else if phase === "latest"}
        <h1>{t("update.latest")}</h1>
        <p>{t("update.latestHint")}</p>
      {:else if phase === "checkFailed"}
        <h1>{t("update.checkFailed")}</h1>
        <p>{t("update.checkFailedHint")}</p>
        <p class="detail">{errorText}</p>
      {:else if phase === "installFailed"}
        <h1>{t("update.installFailed")}</h1>
        <p>{t("update.installFailedHint")} <span class="url">{RELEASES_PAGE}</span></p>
        <p class="detail">{errorText}</p>
      {:else if info}
        <h1>{t("update.available", { version: info.version })}</h1>
        {#if phase === "available"}
          <p>{t("update.installed", { version: info.currentVersion })}</p>
          {#if info.installable}
            <p>{t("update.restartHint")}</p>
          {:else}
            <p>{t("update.notInstallable")} <span class="url">{RELEASES_PAGE}</span></p>
          {/if}
        {:else if phase === "installing"}
          <p>{t("update.installing")}</p>
        {:else}
          <progress max={total ?? undefined} value={total ? downloaded : undefined} aria-label={t("update.downloading")}></progress>
          <p>
            {t("update.downloading")}
            {formatMegabytes(downloaded)}{#if total}&nbsp;/ {formatMegabytes(total)}{/if}
          </p>
        {/if}
      {/if}
    </div>

    <div class="buttons">
      {#if phase === "available" && info?.installable}
        <button type="button" onclick={close}>{t("update.later")}</button>
        <button type="button" class="primary" onclick={install}>{t("update.install")}</button>
      {:else if phase === "downloading"}
        <button type="button" onclick={close}>{t("update.cancel")}</button>
      {:else if phase === "checkFailed" || phase === "installFailed"}
        <button type="button" onclick={close}>{t("update.close")}</button>
        <button type="button" class="primary" onclick={check}>{t("settings.retry")}</button>
      {:else if phase !== "installing"}
        <button type="button" onclick={close}>{t("update.close")}</button>
      {/if}
    </div>
  </main>
{/if}

<style>
  :global(body.update-body) {
    background: var(--plane);
  }

  .page {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100vh;
    padding: 20px;
  }

  .text {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  h1 {
    margin: 0 0 8px;
    font-size: 17px;
  }

  p {
    margin: 0 0 6px;
    line-height: 1.45;
    color: var(--ink-secondary);
  }

  .url {
    color: var(--ink);
    user-select: all;
  }

  .detail {
    font-size: 11px;
    overflow-wrap: anywhere;
  }

  progress {
    width: 100%;
    height: 8px;
    margin: 6px 0 8px;
    accent-color: var(--accent);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    min-height: 34px;
  }

  .buttons button {
    padding: 8px 16px;
    border: 0;
    border-radius: 999px;
    background: var(--pill);
    font-weight: 600;
    cursor: pointer;
  }

  .buttons .primary {
    background: var(--accent);
    color: var(--accent-ink);
  }
</style>
