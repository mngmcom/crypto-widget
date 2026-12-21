<script lang="ts">
  import { disable as disableAutostart, enable as enableAutostart, isEnabled as autostartEnabled } from "@tauri-apps/plugin-autostart";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { onDestroy, onMount } from "svelte";
  import type { Appearance } from "../lib/appearance";
  import { loadCatalog, tickerOwners, type CatalogCoin } from "../lib/catalog";
  import { assignColor, type ColorSlot } from "../lib/colors";
  import { currencyName } from "../lib/format";
  import { pickQuote } from "../lib/history";
  import { LANGUAGES, setLanguage, t, type Language, type MessageKey } from "../lib/i18n.svelte";
  import Icon from "../lib/Icon.svelte";
  import {
    compareCoins,
    CURRENCIES,
    DEFAULT_SETTINGS,
    loadSettings,
    onSettingChanged,
    saveSetting,
    type Settings,
  } from "../lib/settings";
  import { SOURCE_INFO, SOURCES, sourceLabel } from "../lib/sources";
  import { setCoinGeckoKey } from "../lib/sources/coingecko";
  import { watchTheme } from "../lib/theme";
  import type { CoinMeta, Fiat, Markets, SourceId, ThemePreference, ViewMode } from "../lib/types";
  import AppearanceSettings from "./AppearanceSettings.svelte";
  import CoinList from "./CoinList.svelte";

  let settings = $state<Settings>(structuredClone(DEFAULT_SETTINGS));
  let catalog = $state<CatalogCoin[]>([]);
  let catalogComplete = $state(false);
  let catalogError = $state<string | null>(null);
  let markets = $state<Markets | undefined>(undefined);
  let marketsError = $state(false);
  let search = $state("");
  let autostart = $state(false);
  let theme = $state<"light" | "dark">("light");
  let keyDraft = $state("");
  type Tab = "general" | "design";
  let tab = $state<Tab>("general");

  let stopTheme: () => void = () => {};
  let unlisten: (() => void) | undefined;
  let catalogRequest = 0;
  let marketsRequest = 0;

  const isNativeCurrency = $derived(SOURCES[settings.source].nativeQuotes.includes(settings.currency));

  /** Catalog plus selected/favourite coins that are not (or no longer) in the top 500. */
  const allCoins = $derived.by(() => {
    const byId = new Map<string, CatalogCoin>(catalog.map((coin) => [coin.id, coin]));
    for (const id of [...settings.selected, ...settings.favorites]) {
      const meta = settings.coins[id];
      if (meta && !byId.has(id)) byId.set(id, { ...meta, price: null, change24h: null, marketCap: null });
    }
    return [...byId.values()];
  });

  const available = $derived.by(() => {
    if (!markets) return undefined;
    const owners = tickerOwners(allCoins);
    const result = new Map<string, boolean>();
    for (const coin of allCoins) {
      const ownsTicker = markets.all || owners.get(coin.symbol) === coin.id;
      result.set(coin.id, ownsTicker && pickQuote(markets, coin.symbol, settings.currency) !== undefined);
    }
    return result;
  });

  const visibleCoins = $derived.by(() => {
    const query = search.trim().toLowerCase();
    const list = query
      ? allCoins.filter((coin) => coin.name.toLowerCase().includes(query) || coin.symbol.toLowerCase().includes(query))
      : allCoins;
    return [...list].sort((a, b) => compareCoins(a, b, settings.favorites));
  });

  /** Applies a setting locally right away (so consecutive edits see it) and persists/broadcasts it. */
  function update<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
    settings[key] = value;
    return saveSetting(key, value);
  }

  function meta(coin: CatalogCoin): CoinMeta {
    return { id: coin.id, symbol: coin.symbol, name: coin.name, image: coin.image, rank: coin.rank };
  }

  async function refreshCatalog(force = false): Promise<void> {
    const request = ++catalogRequest;
    catalogError = null;
    catalogComplete = false;
    try {
      await loadCatalog(
        settings.currency,
        (coins, complete) => {
          if (request !== catalogRequest) return;
          catalog = coins;
          catalogComplete = complete;
          if (complete) void syncCoinMeta(coins);
        },
        { force },
      );
    } catch (error) {
      if (request === catalogRequest) {
        catalogError = error instanceof Error ? error.message : String(error);
        catalogComplete = true;
      }
    }
  }

  /** Keeps rank, name and icon of stored coins up to date, so the widget order stays right. */
  async function syncCoinMeta(coins: CatalogCoin[]): Promise<void> {
    const next = { ...settings.coins };
    let changed = false;
    for (const coin of coins) {
      const stored = next[coin.id];
      if (!stored) continue;
      const fresh = meta(coin);
      if (JSON.stringify(stored) !== JSON.stringify(fresh)) {
        next[coin.id] = fresh;
        changed = true;
      }
    }
    if (changed) await update("coins", next);
  }

  async function refreshMarkets(): Promise<void> {
    const request = ++marketsRequest;
    markets = undefined;
    marketsError = false;
    try {
      const result = await SOURCES[settings.source].markets();
      if (request === marketsRequest) markets = result;
    } catch {
      if (request === marketsRequest) marketsError = true;
    }
  }

  async function toggleSelected(coin: CatalogCoin): Promise<void> {
    const isSelected = settings.selected.includes(coin.id);
    if (isSelected) {
      await update(
        "selected",
        settings.selected.filter((id) => id !== coin.id),
      );
      return;
    }
    await update("coins", { ...settings.coins, [coin.id]: meta(coin) });
    if (!settings.colors[coin.id]) {
      const taken = settings.selected.map((id) => settings.colors[id]).filter((slot): slot is ColorSlot => !!slot);
      await update("colors", { ...settings.colors, [coin.id]: assignColor(coin.id, taken) });
    }
    await update("selected", [...settings.selected, coin.id]);
  }

  async function toggleFavorite(coin: CatalogCoin): Promise<void> {
    const isFavorite = settings.favorites.includes(coin.id);
    if (!isFavorite) await update("coins", { ...settings.coins, [coin.id]: meta(coin) });
    await update(
      "favorites",
      isFavorite ? settings.favorites.filter((id) => id !== coin.id) : [...settings.favorites, coin.id],
    );
  }

  function setColor(coin: CatalogCoin, slot: ColorSlot): void {
    void update("colors", { ...settings.colors, [coin.id]: slot });
  }

  /** Applies the language in this window; the widget follows via the settings event. */
  function applyLanguage(lang: Language): void {
    setLanguage(lang);
    document.title = t("settings.windowTitle");
  }

  function setUiLanguage(lang: Language): void {
    applyLanguage(lang);
    void update("language", lang);
  }

  function setSource(source: SourceId): void {
    void update("source", source);
  }

  function setCurrency(currency: Fiat): void {
    void update("currency", currency);
  }

  function setTheme(preference: ThemePreference): void {
    void update("theme", preference);
  }

  /**
   * Color pickers and sliders fire many input events per second. The widget follows every change,
   * but only one save runs at a time; the latest value is sent when it is done.
   */
  let appearanceSaving = false;
  let appearancePending: Appearance | undefined;

  async function setAppearance(appearance: Appearance): Promise<void> {
    settings.appearance = appearance;
    appearancePending = appearance;
    if (appearanceSaving) return;
    appearanceSaving = true;
    try {
      while (appearancePending) {
        const next = appearancePending;
        appearancePending = undefined;
        await saveSetting("appearance", next);
      }
    } finally {
      appearanceSaving = false;
    }
  }

  const tabs: Array<{ id: Tab; key: MessageKey }> = [
    { id: "general", key: "settings.tabGeneral" },
    { id: "design", key: "settings.tabDesign" },
  ];

  /** Arrow keys move between tabs (WAI-ARIA tabs pattern). */
  function tabKeydown(event: KeyboardEvent): void {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = tabs.findIndex((entry) => entry.id === tab);
    const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    tab = next.id;
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  function setView(view: ViewMode): void {
    void update("view", view);
  }

  function saveKey(): void {
    if (keyDraft.trim() !== settings.coingeckoKey) void update("coingeckoKey", keyDraft.trim());
  }

  /**
   * The dev build loads its UI from the Vite dev server, which is not running at login, and would
   * register target\debug\crypto-widget.exe for autostart. Only an installed build may do that.
   */
  const DEV_BUILD = import.meta.env.DEV;

  async function setAutostart(on: boolean): Promise<void> {
    if (DEV_BUILD) return;
    try {
      if (on) await enableAutostart();
      else await disableAutostart();
    } finally {
      autostart = await autostartEnabled().catch(() => false);
    }
  }

  function applyTheme(): void {
    stopTheme();
    // The native title bar follows the window theme; null means "follow the system".
    void getCurrentWindow()
      .setTheme(settings.theme === "system" ? null : settings.theme)
      .catch(() => {});
    stopTheme = watchTheme(settings.theme, (resolved) => (theme = resolved));
    theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }

  onMount(async () => {
    settings = await loadSettings();
    applyLanguage(settings.language);
    keyDraft = settings.coingeckoKey;
    setCoinGeckoKey(settings.coingeckoKey);
    applyTheme();
    autostart = await autostartEnabled().catch(() => false);
    void refreshCatalog();
    void refreshMarkets();

    unlisten = await onSettingChanged((key, value) => {
      // Own appearance edits are already applied; an older echo must not undo a newer drag.
      if (key === "appearance" && appearanceSaving) return;
      (settings as unknown as Record<string, unknown>)[key] = value;
      if (key === "language") applyLanguage(settings.language);
      if (key === "theme") applyTheme();
      if (key === "currency") void refreshCatalog();
      if (key === "source") void refreshMarkets();
      if (key === "coingeckoKey") setCoinGeckoKey(settings.coingeckoKey);
    });
  });

  onDestroy(() => {
    stopTheme();
    unlisten?.();
  });

  const viewOptions: Array<{ id: ViewMode; key: MessageKey }> = [
    { id: "stacked", key: "view.stacked" },
    { id: "overlay", key: "view.overlay" },
  ];
</script>

<div class="page">
  <div class="tabs" role="tablist" aria-label={t("settings.tabs")}>
    {#each tabs as entry (entry.id)}
      <button
        type="button"
        role="tab"
        id="tab-{entry.id}"
        aria-selected={tab === entry.id}
        aria-controls="panel-{entry.id}"
        tabindex={tab === entry.id ? 0 : -1}
        class:on={tab === entry.id}
        onclick={() => (tab = entry.id)}
        onkeydown={tabKeydown}
      >
        {t(entry.key)}
      </button>
    {/each}
  </div>

  {#if tab === "design"}
    <div class="panel" role="tabpanel" id="panel-design" aria-labelledby="tab-design">
      <AppearanceSettings
        preference={settings.theme}
        appearance={settings.appearance}
        current={theme}
        currency={settings.currency}
        onTheme={setTheme}
        onAppearance={setAppearance}
      />
    </div>
  {:else}
    <div class="panel" role="tabpanel" id="panel-general" aria-labelledby="tab-general">
      <section class="card language">
        <span class="language-label">{t("settings.language")}</span>
        <div class="segmented" role="radiogroup" aria-label={t("settings.language")}>
          {#each LANGUAGES as option (option.id)}
            <button
              type="button"
              role="radio"
              lang={option.id}
              aria-checked={settings.language === option.id}
              class:on={settings.language === option.id}
              onclick={() => setUiLanguage(option.id)}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </section>

      <section class="card">
        <h2>{t("settings.source")}</h2>
        <div class="sources" role="radiogroup" aria-label={t("settings.source")}>
          {#each SOURCE_INFO as info (info.id)}
            <label class="source" class:active={settings.source === info.id}>
              <input
                type="radio"
                name="source"
                value={info.id}
                checked={settings.source === info.id}
                onchange={() => setSource(info.id)}
              />
              <span>
                <strong>{info.label}</strong>{#if info.id === "coinbase"}<span class="muted">&nbsp;· {t("settings.default")}</span>{/if}
                <small>{t(info.descriptionKey)}</small>
              </span>
            </label>
          {/each}
        </div>
        <label class="field">
          <span>{t("settings.apiKey")} <span class="muted">{t("settings.apiKeyHint")}</span></span>
          <input type="password" bind:value={keyDraft} onblur={saveKey} placeholder="CG-…" autocomplete="off" spellcheck="false" />
        </label>
      </section>

      <section class="card grid">
        <label class="field">
          <span>{t("settings.currency")}</span>
          <select value={settings.currency} onchange={(e) => setCurrency(e.currentTarget.value as Fiat)}>
            {#each CURRENCIES as code (code)}
              <option value={code}>{code} – {currencyName(code)}</option>
            {/each}
          </select>
          {#if !isNativeCurrency}
            <small class="muted">{t("settings.converted", { source: sourceLabel(settings.source), currency: settings.currency })}</small>
          {/if}
        </label>

        <div class="field">
          <span>{t("settings.charts")}</span>
          <div class="segmented" role="radiogroup" aria-label={t("settings.charts")}>
            {#each viewOptions as option (option.id)}
              <button type="button" role="radio" aria-checked={settings.view === option.id} class:on={settings.view === option.id} onclick={() => setView(option.id)}>
                {t(option.key)}
              </button>
            {/each}
          </div>
        </div>

        <label class="check" class:disabled={DEV_BUILD}>
          <input type="checkbox" checked={autostart} disabled={DEV_BUILD} onchange={(e) => setAutostart(e.currentTarget.checked)} />
          <span>
            {t("settings.autostart")}
            {#if DEV_BUILD}<span class="muted">({t("settings.autostartDevBuild")})</span>{/if}
          </span>
        </label>

        <label class="check">
          <input type="checkbox" checked={settings.locked} onchange={(e) => void update("locked", e.currentTarget.checked)} />
          <span>
            {t("settings.locked")}
            <span class="muted">({t("settings.lockedHint")})</span>
          </span>
        </label>
      </section>

      <section class="card coins-card">
        <div class="coins-head">
          <h2>{t("settings.coins")} <span class="muted count">{t("settings.selectedCount", { count: settings.selected.length })}</span></h2>
          <div class="search">
            <Icon name="search" />
            <input type="search" bind:value={search} placeholder={t("settings.search")} aria-label={t("settings.searchLabel")} />
          </div>
          <p class="muted hint">
            {t("settings.orderHint")}
            {#if !catalogComplete && !catalogError}{t("settings.listLoading")}{/if}
            {#if marketsError}<span class="error">{t("settings.availabilityUnknown", { source: sourceLabel(settings.source) })}</span>{/if}
          </p>
          {#if catalogError}
            <p class="error">
              {t("settings.catalogError")}
              <button type="button" class="link" onclick={() => refreshCatalog(true)}>{t("settings.retry")}</button>
            </p>
          {/if}
        </div>
        <CoinList
          coins={visibleCoins}
          selected={settings.selected}
          favorites={settings.favorites}
          colors={settings.colors}
          {available}
          currency={settings.currency}
          dark={theme === "dark"}
          sourceName={sourceLabel(settings.source)}
          onToggleSelected={toggleSelected}
          onToggleFavorite={toggleFavorite}
          onColor={setColor}
        />
      </section>
    </div>
  {/if}

  <p class="muted footer">{t("settings.footer", { source: sourceLabel(settings.source) })}</p>
</div>

<style>
  :global(body.settings-body) {
    background: var(--plane);
  }

  .page {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-width: 720px;
    margin: 0 auto;
    padding: 16px;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--border);
  }

  .tabs button {
    margin-bottom: -1px;
    padding: 8px 14px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    font-weight: 600;
    color: var(--ink-secondary);
    cursor: pointer;
  }

  .tabs button:hover {
    color: var(--ink);
  }

  .tabs button.on {
    border-bottom-color: var(--accent);
    color: var(--ink);
  }

  /* Shared with the tab components (AppearanceSettings). */
  .page :global(.card) {
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .card.language {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-block: 10px;
  }

  .language-label {
    font-weight: 600;
  }

  .card.language .segmented {
    min-width: 220px;
  }

  .card.grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px 18px;
  }

  .page :global(h2) {
    margin: 0 0 10px;
    font-size: 15px;
  }

  .sources {
    display: grid;
    gap: 6px;
    margin-bottom: 12px;
  }

  .source {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 10px;
    cursor: pointer;
  }

  .source.active {
    border-color: var(--accent);
  }

  .source input {
    margin-top: 2px;
    accent-color: var(--accent);
  }

  .source small {
    display: block;
    color: var(--ink-secondary);
  }

  .page :global(.field) {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-weight: 600;
  }

  .page :global(.field small),
  .page :global(.field .muted) {
    font-weight: 400;
  }

  input[type="password"],
  input[type="search"],
  select {
    width: 100%;
    padding: 7px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
  }

  .page :global(.segmented) {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 999px;
    background: var(--pill);
  }

  .page :global(.segmented button) {
    flex: 1;
    padding: 5px 8px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    font-weight: 600;
    color: var(--ink-secondary);
    cursor: pointer;
  }

  .page :global(.segmented button.on) {
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
  }

  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    align-self: end;
    cursor: pointer;
  }

  .check input {
    accent-color: var(--accent);
  }

  .check.disabled {
    cursor: default;
  }

  .coins-card {
    padding-top: 0;
  }

  .coins-head {
    position: sticky;
    top: 0;
    z-index: 5;
    margin: 0 -16px;
    padding: 14px 16px 8px;
    border-radius: var(--radius) var(--radius) 0 0;
    background: var(--surface);
  }

  .count {
    margin-left: 6px;
    font-size: 12px;
    font-weight: 400;
  }

  .search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search :global(svg) {
    position: absolute;
    left: 9px;
    width: 15px;
    height: 15px;
    color: var(--ink-secondary);
  }

  .search input {
    padding-left: 30px;
  }

  .hint {
    margin: 8px 0 0;
    font-size: 12px;
  }

  .error {
    margin: 6px 0 0;
    color: var(--down);
  }

  .page :global(.link) {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
  }

  .footer {
    margin: 0;
    text-align: center;
    font-size: 11px;
  }

  @media (max-width: 520px) {
    .card.grid {
      grid-template-columns: 1fr;
    }
  }
</style>
