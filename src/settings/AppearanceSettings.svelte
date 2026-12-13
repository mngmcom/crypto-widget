<script lang="ts">
  import {
    contrastRatio,
    DEFAULT_APPEARANCE,
    normalizeHex,
    RADIUS_MAX,
    RADIUS_MIN,
    widgetTokens,
    type Appearance,
    type ResolvedTheme,
    type ThemeAppearance,
  } from "../lib/appearance";
  import { colorOf } from "../lib/colors";
  import { formatPrice } from "../lib/format";
  import { t, type MessageKey } from "../lib/i18n.svelte";
  import type { Fiat, ThemePreference } from "../lib/types";

  let {
    preference,
    appearance,
    current,
    onTheme,
    onAppearance,
    currency,
  }: {
    preference: ThemePreference;
    appearance: Appearance;
    /** The theme the system uses right now (decides which card is marked active). */
    current: ResolvedTheme;
    onTheme: (preference: ThemePreference) => void;
    onAppearance: (appearance: Appearance) => void;
    currency: Fiat;
  } = $props();

  const themeOptions: Array<{ id: ThemePreference; key: MessageKey }> = [
    { id: "system", key: "theme.system" },
    { id: "light", key: "theme.light" },
    { id: "dark", key: "theme.dark" },
  ];
  const themeNames: Record<ResolvedTheme, MessageKey> = { light: "theme.light", dark: "theme.dark" };

  /** With a fixed theme only its settings matter; "System" switches between both. */
  const shownThemes = $derived<ResolvedTheme[]>(preference === "system" ? ["light", "dark"] : [preference]);

  /** Contrast only means something when the background mostly hides the desktop. */
  const LOW_CONTRAST = 3;
  const CONTRAST_MIN_OPACITY = 50;

  function setTheme(theme: ResolvedTheme, patch: Partial<ThemeAppearance>): void {
    onAppearance({ ...appearance, [theme]: { ...appearance[theme], ...patch } });
  }

  function commitHex(theme: ResolvedTheme, field: "background" | "text", input: HTMLInputElement): void {
    const hex = normalizeHex(input.value);
    if (hex) setTheme(theme, { [field]: hex });
    input.value = hex ?? appearance[theme][field];
  }

  function previewStyle(theme: ResolvedTheme): string {
    return Object.entries(widgetTokens(appearance, theme))
      .map(([name, value]) => `${name}: ${value}`)
      .join("; ");
  }

  function isDefault(theme: ResolvedTheme): boolean {
    return JSON.stringify(appearance[theme]) === JSON.stringify(DEFAULT_APPEARANCE[theme]);
  }

  const allDefault = $derived(JSON.stringify(appearance) === JSON.stringify(DEFAULT_APPEARANCE));
</script>

<section class="card">
  <h2>{t("design.base")}</h2>
  <div class="segmented" role="radiogroup" aria-label={t("design.base")}>
    {#each themeOptions as option (option.id)}
      <button type="button" role="radio" aria-checked={preference === option.id} class:on={preference === option.id} onclick={() => onTheme(option.id)}>
        {t(option.key)}
      </button>
    {/each}
  </div>
  <p class="muted hint">{preference === "system" ? t("design.systemHint") : t("design.fixedHint")}</p>
</section>

{#each shownThemes as theme (theme)}
  {@const style = appearance[theme]}
  {@const lowContrast = style.opacity >= CONTRAST_MIN_OPACITY && contrastRatio(style.text, style.background) < LOW_CONTRAST}
  <section class="card">
    <div class="card-head">
      <h2>
        {t(themeNames[theme])}
        {#if preference === "system" && theme === current}<span class="badge">{t("design.active")}</span>{/if}
      </h2>
      <button type="button" class="link" disabled={isDefault(theme)} onclick={() => onAppearance({ ...appearance, [theme]: { ...DEFAULT_APPEARANCE[theme] } })}>
        {t("design.resetTheme")}
      </button>
    </div>

    <div class="theme-grid">
      <div class="controls">
        <div class="field">
          <span>{t("design.background")}</span>
          <div class="color">
            <input type="color" value={style.background} aria-label={t("design.background")} oninput={(e) => setTheme(theme, { background: e.currentTarget.value })} />
            <input
              type="text"
              value={style.background}
              maxlength="7"
              spellcheck="false"
              aria-label={t("design.hex", { name: t("design.background") })}
              onchange={(e) => commitHex(theme, "background", e.currentTarget)}
            />
          </div>
        </div>

        <label class="field">
          <span class="row-label">{t("design.opacity")} <output>{style.opacity} %</output></span>
          <input type="range" min="0" max="100" step="1" value={style.opacity} oninput={(e) => setTheme(theme, { opacity: Number(e.currentTarget.value) })} />
        </label>

        <div class="field">
          <span>{t("design.text")}</span>
          <div class="color">
            <input type="color" value={style.text} aria-label={t("design.text")} oninput={(e) => setTheme(theme, { text: e.currentTarget.value })} />
            <input
              type="text"
              value={style.text}
              maxlength="7"
              spellcheck="false"
              aria-label={t("design.hex", { name: t("design.text") })}
              onchange={(e) => commitHex(theme, "text", e.currentTarget)}
            />
          </div>
          {#if lowContrast}<small class="warn">{t("design.lowContrast")}</small>{/if}
        </div>
      </div>

      <div class="preview" role="img" aria-label={t("design.preview")}>
        <div class="mini" style={previewStyle(theme)}>
          <div class="mini-top"><strong>{t("app.name")}</strong><span class="mini-muted">{currency}</span></div>
          <div class="mini-row"><strong>Bitcoin</strong><span class="mini-muted">BTC</span><span class="mini-price">{formatPrice(44232.45, currency)}</span></div>
          <svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true">
            <line x1="0" x2="120" y1="12" y2="12" />
            <line x1="0" x2="120" y1="28" y2="28" />
            <polyline
              points="0,8 10,10 20,9 30,16 40,14 50,13 60,15 70,14 80,30 90,34 100,27 110,29 120,28"
              style:stroke={colorOf("yellow", theme === "dark")}
            />
          </svg>
        </div>
      </div>
    </div>
  </section>
{/each}

<section class="card">
  <label class="field">
    <span class="row-label">{t("design.radius")} <output>{appearance.radius} px</output></span>
    <input
      type="range"
      min={RADIUS_MIN}
      max={RADIUS_MAX}
      step="1"
      value={appearance.radius}
      oninput={(e) => onAppearance({ ...appearance, radius: Number(e.currentTarget.value) })}
    />
  </label>
</section>

<div class="reset-all">
  <button type="button" class="link" disabled={allDefault} onclick={() => onAppearance(structuredClone(DEFAULT_APPEARANCE))}>
    {t("design.resetAll")}
  </button>
</div>

<style>
  .card-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .badge {
    margin-left: 6px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--pill);
    color: var(--ink-secondary);
    font-size: 11px;
    font-weight: 600;
    vertical-align: 2px;
  }

  .hint {
    margin: 8px 0 0;
    font-size: 12px;
  }

  .theme-grid {
    display: grid;
    grid-template-columns: 1fr 200px;
    gap: 16px;
  }

  .controls {
    display: grid;
    gap: 12px;
  }

  .row-label {
    display: flex;
    justify-content: space-between;
  }

  output {
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    color: var(--ink-secondary);
  }

  .color {
    display: flex;
    gap: 8px;
  }

  input[type="color"] {
    flex: none;
    width: 44px;
    height: 32px;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    cursor: pointer;
  }

  input[type="text"] {
    width: 100%;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-family: ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", monospace;
  }

  input[type="range"] {
    width: 100%;
    accent-color: var(--accent);
  }

  .warn {
    font-weight: 400;
    color: var(--warn);
  }

  /* A checkerboard stands for the desktop, so the opacity is visible. */
  .preview {
    display: grid;
    place-items: center;
    padding: 14px;
    border-radius: 10px;
    background:
      linear-gradient(135deg, rgba(122, 42, 110, 0.55), rgba(242, 166, 0, 0.35)),
      repeating-conic-gradient(#c8c8c8 0 25%, #f2f2f2 0 50%) 0 0 / 16px 16px;
  }

  .mini {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--card-border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font-size: 11px;
  }

  .mini-top,
  .mini-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    white-space: nowrap;
  }

  .mini-top {
    margin-bottom: 6px;
  }

  .mini-muted {
    overflow: hidden;
    color: var(--ink-secondary);
    text-overflow: ellipsis;
  }

  .mini-price {
    margin-left: auto;
    font-weight: 700;
  }

  .mini svg {
    display: block;
    width: 100%;
    height: 40px;
    margin-top: 4px;
  }

  .mini line {
    stroke: var(--grid);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .mini polyline {
    fill: none;
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }

  .reset-all {
    text-align: center;
  }

  .link:disabled {
    color: var(--ink-secondary);
    text-decoration: none;
    cursor: default;
  }

  @media (max-width: 520px) {
    .theme-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
