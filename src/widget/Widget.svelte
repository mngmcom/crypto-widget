<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { listen, type UnlistenFn } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { saveWindowState, StateFlags } from "@tauri-apps/plugin-window-state";
  import { onDestroy, onMount, tick } from "svelte";
  import { applyWidgetAppearance } from "../lib/appearance";
  import { colorOf } from "../lib/colors";
  import { formatClock, formatTime } from "../lib/format";
  import { loadHistory } from "../lib/history";
  import { language, setLanguage, t, type Language } from "../lib/i18n.svelte";
  import Icon from "../lib/Icon.svelte";
  import { refreshIntervalMs } from "../lib/ranges";
  import { DEFAULT_SETTINGS, loadSettings, onSettingChanged, saveSetting, selectedCoins, type Settings } from "../lib/settings";
  import { setCoinGeckoKey } from "../lib/sources/coingecko";
  import { sourceLabel } from "../lib/sources";
  import { watchTheme } from "../lib/theme";
  import { CoinUnavailableError, type RangeId } from "../lib/types";
  import type { OverlayLine } from "./chart";
  import CoinRow from "./CoinRow.svelte";
  import OverlayChart from "./OverlayChart.svelte";
  import RangeBar from "./RangeBar.svelte";
  import type { CoinState } from "./state";

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let ready = $state(false);
  let states = $state<Record<string, CoinState>>({});
  let theme = $state<"light" | "dark">("light");
  let lastUpdate = $state<number | null>(null);
  let hoverTime = $state<number | null>(null);

  const coins = $derived(selectedCoins(settings));
  /** The header moves the window by dragging, unless the widget is locked (attribute left out). */
  const dragRegion = $derived(settings.locked ? undefined : "");
  const dark = $derived(theme === "dark");
  /** Charts redraw their canvas (colors, axis labels) when theme, appearance or language change. */
  const chartKey = $derived(`${theme}|${JSON.stringify(settings.appearance[theme])}|${language()}`);
  const shownStates = $derived(coins.map((coin) => states[coin.id]).filter((s) => s !== undefined));
  const anyLoading = $derived(shownStates.some((s) => s.loading));
  const anyStale = $derived(shownStates.some((s) => s.result?.stale || (s.error && !s.unavailable)));

  let stopTheme: () => void = () => {};
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  const unlisteners: UnlistenFn[] = [];
  /** Increases with every reload, so answers to outdated requests are dropped. */
  let generation = 0;

  function coinColor(id: string): string {
    return colorOf(settings.colors[id], dark);
  }

  async function reload(force = false): Promise<void> {
    const current = ++generation;
    const { source, currency, range } = settings;
    const list = coins;
    for (const coin of list) {
      states[coin.id] = { ...(states[coin.id] ?? {}), loading: true };
    }
    await Promise.all(
      list.map(async (coin) => {
        try {
          const result = await loadHistory(source, coin, currency, range, { force });
          if (current !== generation) return;
          states[coin.id] = { loading: false, result };
        } catch (error) {
          if (current !== generation) return;
          states[coin.id] = {
            loading: false,
            unavailable: error instanceof CoinUnavailableError,
            error: error instanceof Error ? error.message : String(error),
          };
          console.warn(`loading ${coin.symbol} failed`, error);
        }
      }),
    );
    if (current === generation) lastUpdate = Date.now();
  }

  /**
   * Loads again after source, currency or range changed. The previous charts stay visible
   * (dimmed) until the new data is in, so the widget never flashes empty.
   */
  function resetAndReload(): void {
    void reload();
    restartTimer();
  }

  function restartTimer(): void {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(() => void reload(true), refreshIntervalMs(settings.range));
  }

  function applyTheme(): void {
    stopTheme();
    stopTheme = watchTheme(settings.theme, (resolved) => {
      // Tokens first, so charts redrawing for the new theme read the new colors.
      applyWidgetAppearance(settings.appearance, resolved);
      theme = resolved;
    });
    theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    applyWidgetAppearance(settings.appearance, theme);
  }

  /** Switches the UI language here and in the tray menu / window titles (Rust side). */
  function applyLanguage(lang: Language): void {
    setLanguage(lang);
    void invoke("set_language", { language: lang }).catch(() => {});
  }

  function selectRange(range: RangeId): void {
    if (range === settings.range) return;
    // The reload happens when the settings-changed event comes back (same path as other windows).
    settings.range = range;
    void saveSetting("range", range);
  }

  function toggleView(): void {
    settings.view = settings.view === "stacked" ? "overlay" : "stacked";
    void saveSetting("view", settings.view);
  }

  /** Tells Rust about the lock: the window stops being resizable and the tray entry is checked. */
  function applyLock(): void {
    void invoke("set_locked", { locked: settings.locked }).catch(() => {});
  }

  /** Locks or unlocks; every window (and the tray menu) follows via the settings-changed event. */
  function toggleLock(): void {
    settings.locked = !settings.locked;
    void saveSetting("locked", settings.locked);
  }

  function openSettings(): void {
    void invoke("open_settings");
  }

  function startResize(event: MouseEvent): void {
    if (event.button === 0 && !settings.locked) void getCurrentWindow().startResizeDragging("SouthEast");
  }

  /** Persists position and size shortly after moving/resizing (not only on a clean exit). */
  let saveStateTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleWindowStateSave(): void {
    clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(() => {
      void saveWindowState(StateFlags.POSITION | StateFlags.SIZE).catch(() => {});
    }, 800);
  }

  /** Resolves once the current DOM has been painted (two frames), or after 300 ms at the latest. */
  function afterPaint(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 300);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          clearTimeout(timer);
          resolve();
        }),
      );
    });
  }

  onMount(async () => {
    settings = await loadSettings();
    applyLanguage(settings.language);
    setCoinGeckoKey(settings.coingeckoKey);
    applyTheme();
    applyLock();
    ready = true;
    // Window state is restored by now: make sure the widget starts below all other windows. Called
    // once the card is on screen, because on Linux it also repaints the window (see lib.rs).
    void tick()
      .then(afterPaint)
      .then(() => invoke("widget_ready"));
    resetAndReload();

    unlisteners.push(
      await onSettingChanged((key, value) => {
        (settings as unknown as Record<string, unknown>)[key] = value;
        if (key === "language") applyLanguage(settings.language);
        if (key === "theme") applyTheme();
        if (key === "appearance") applyWidgetAppearance(settings.appearance, theme);
        if (key === "coingeckoKey") setCoinGeckoKey(settings.coingeckoKey);
        if (key === "locked") applyLock();
        if (key === "source" || key === "currency" || key === "range") resetAndReload();
        if (key === "selected") void reload();
      }),
      await listen("reload-requested", () => void reload(true)),
      await listen("lock-toggle-requested", toggleLock),
      await getCurrentWindow().onMoved(scheduleWindowStateSave),
      await getCurrentWindow().onResized(scheduleWindowStateSave),
    );
  });

  onDestroy(() => {
    stopTheme();
    clearTimeout(saveStateTimer);
    if (refreshTimer) clearInterval(refreshTimer);
    unlisteners.forEach((unlisten) => unlisten());
  });

  const overlayLines = $derived<OverlayLine[]>(
    coins
      .filter((coin) => (states[coin.id]?.result?.series.p.length ?? 0) > 1)
      .map((coin) => ({
        id: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        color: coinColor(coin.id),
        series: states[coin.id]!.result!.series,
      })),
  );
  const overlayHints = $derived.by(() => {
    const results = coins.map((coin) => states[coin.id]?.result).filter((r) => r !== undefined);
    return {
      limited: results.some((r) => r.limited),
      converted: results.some((r) => r.converted),
      missing: coins.filter((coin) => states[coin.id]?.unavailable).map((coin) => coin.symbol),
    };
  });
</script>

<div class="card" class:hidden={!ready}>
  <header class="top" data-tauri-drag-region={dragRegion}>
    <div class="title" data-tauri-drag-region={dragRegion}>
      <span class="name" data-tauri-drag-region={dragRegion}>{t("app.name")}</span>
      <span class="status" data-tauri-drag-region={dragRegion}>
        {#if hoverTime !== null}
          {formatTime(hoverTime, settings.range)}
        {:else if anyLoading && lastUpdate === null}
          {t("widget.loading")}
        {:else if anyStale}
          {lastUpdate ? t("widget.offlineSince", { time: formatClock(lastUpdate) }) : t("widget.offline")}
        {:else if lastUpdate}
          {sourceLabel(settings.source)} · {settings.currency} · {formatClock(lastUpdate)}
        {/if}
      </span>
    </div>
    <div class="actions">
      <button
        class="icon-button"
        type="button"
        title={settings.view === "stacked" ? t("widget.showOverlay") : t("widget.showStacked")}
        aria-label={settings.view === "stacked" ? t("widget.showOverlay") : t("widget.showStacked")}
        onclick={toggleView}
      >
        <Icon name={settings.view === "stacked" ? "overlay" : "stacked"} />
      </button>
      <button
        class="icon-button"
        class:on={settings.locked}
        type="button"
        title={settings.locked ? t("widget.unlock") : t("widget.lock")}
        aria-label={settings.locked ? t("widget.unlock") : t("widget.lock")}
        aria-pressed={settings.locked}
        onclick={toggleLock}
      >
        <Icon name={settings.locked ? "lock" : "unlock"} />
      </button>
      <button class="icon-button" type="button" title={t("widget.reload")} aria-label={t("widget.reload")} onclick={() => reload(true)}>
        <Icon name="refresh" />
      </button>
      <button class="icon-button" type="button" title={t("widget.settings")} aria-label={t("widget.settings")} onclick={openSettings}>
        <Icon name="gear" />
      </button>
    </div>
  </header>

  <main class="content" class:stacked={settings.view === "stacked"}>
    {#if coins.length === 0}
      <div class="empty">
        <p>{t("widget.noCoins")}</p>
        <button type="button" class="primary" onclick={openSettings}>{t("widget.chooseCoins")}</button>
      </div>
    {:else if settings.view === "stacked"}
      {#each coins as coin (coin.id)}
        <CoinRow
          {coin}
          coinState={states[coin.id] ?? { loading: true }}
          color={coinColor(coin.id)}
          currency={settings.currency}
          themeKey={chartKey}
          sourceLabel={sourceLabel(settings.source)}
          bind:hoverTime
        />
      {/each}
    {:else}
      <div class="overlay-wrap" class:refreshing={anyLoading && overlayLines.length > 0}>
        {#if overlayLines.length > 0}
          <OverlayChart lines={overlayLines} currency={settings.currency} range={settings.range} themeKey={chartKey} />
        {:else}
          <p class="note">{anyLoading ? t("widget.loadingData") : t("widget.noData")}</p>
        {/if}
      </div>
      {#if overlayHints.limited || overlayHints.converted || overlayHints.missing.length}
        <p class="hints">
          {#if overlayHints.limited}<span class="warn">{t("hint.limited")}</span>{/if}
          {#if overlayHints.converted}<span>{t("hint.partlyConverted")}</span>{/if}
          {#if overlayHints.missing.length}
            <span>{t("widget.notAt", { source: sourceLabel(settings.source), coins: overlayHints.missing.join(", ") })}</span>
          {/if}
        </p>
      {/if}
    {/if}
  </main>

  <footer class="bottom">
    <RangeBar range={settings.range} onSelect={selectRange} />
    <!-- Hidden, not removed, while locked: the range bar keeps its width. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="grip" class:locked={settings.locked} title={settings.locked ? undefined : t("widget.resize")} onmousedown={startResize}>
      <Icon name="grip" />
    </div>
  </footer>
</div>

<style>
  :global(body.widget-body) {
    background: transparent;
    overflow: hidden;
  }

  .card {
    display: flex;
    flex-direction: column;
    height: 100vh;
    padding: 10px 12px 6px;
    border: 1px solid var(--card-border);
    border-radius: var(--radius);
    background: var(--surface);
    overflow: hidden;
  }

  .card.hidden {
    visibility: hidden;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
    cursor: default;
    user-select: none;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    flex: 1;
  }

  .title .name {
    font-size: 14px;
    font-weight: 700;
  }

  .status {
    overflow: hidden;
    font-size: 11px;
    color: var(--ink-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    gap: 2px;
  }

  .content {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    gap: 10px;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .overlay-wrap {
    flex: 1;
    min-height: 120px;
    transition: opacity 0.2s;
  }

  .overlay-wrap.refreshing {
    opacity: 0.6;
  }

  .empty {
    display: grid;
    place-items: center;
    align-content: center;
    gap: 8px;
    flex: 1;
    color: var(--ink-secondary);
  }

  .empty p {
    margin: 0;
  }

  .primary {
    padding: 7px 14px;
    border: 0;
    border-radius: 999px;
    background: var(--accent);
    color: var(--accent-ink);
    font-weight: 600;
    cursor: pointer;
  }

  .note {
    margin: 10px 0 0;
    color: var(--ink-secondary);
  }

  .hints {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    margin: 0;
    font-size: 11px;
    color: var(--ink-secondary);
  }

  .warn {
    color: var(--warn);
  }

  .bottom {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px solid var(--grid);
  }

  .grip {
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    margin-right: -6px;
    align-self: flex-end;
    color: var(--ink-secondary);
    cursor: nwse-resize;
  }

  .grip.locked {
    visibility: hidden;
  }

  .actions .on {
    color: var(--ink);
  }

  .grip :global(svg) {
    width: 12px;
    height: 12px;
  }
</style>
