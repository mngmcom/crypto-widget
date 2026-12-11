<script lang="ts">
  import { formatPercent, formatPrice } from "../lib/format";
  import { t } from "../lib/i18n.svelte";
  import type { CoinMeta, Fiat } from "../lib/types";
  import Icon from "../lib/Icon.svelte";
  import SparkChart from "./SparkChart.svelte";
  import type { CoinState } from "./state";

  let {
    coin,
    coinState,
    color,
    currency,
    themeKey,
    sourceLabel,
    hoverTime = $bindable(null),
  }: {
    coin: CoinMeta;
    coinState: CoinState;
    color: string;
    currency: Fiat;
    themeKey: string;
    sourceLabel: string;
    /** Time under the shared crosshair (all rows show the price at this time). */
    hoverTime: number | null;
  } = $props();

  let hoverIdx = $state<number | null>(null);
  const series = $derived(coinState.result?.series);

  /** Index in this coin's own series at the shared hover time. */
  function indexAt(time: number): number {
    const times = series?.t ?? [];
    let lo = 0;
    let hi = times.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (times[mid] <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  const shownIdx = $derived.by(() => {
    if (!series || series.p.length === 0) return -1;
    if (hoverIdx !== null) return hoverIdx;
    if (hoverTime !== null) return indexAt(hoverTime);
    return series.p.length - 1;
  });
  const price = $derived(series && shownIdx >= 0 ? series.p[shownIdx] : undefined);
  const change = $derived(
    series && price !== undefined && series.p.length > 1 ? ((price - series.p[0]) / series.p[0]) * 100 : undefined,
  );

  function onHover(idx: number | null): void {
    hoverIdx = idx;
    hoverTime = idx !== null && series ? series.t[idx] : null;
  }
</script>

<section class="row" class:refreshing={coinState.loading && !!series}>
  <header>
    <div class="identity">
      {#if coin.image}
        <img src={coin.image} alt="" width="18" height="18" />
      {:else}
        <span class="dot" style:background={color}></span>
      {/if}
      <span class="name">{coin.name}</span>
      <span class="symbol">{coin.symbol}</span>
    </div>
    <div class="quote">
      <span class="price">{formatPrice(price, currency)}</span>
      {#if change !== undefined}
        <span class="change" class:up={change >= 0} class:down={change < 0}>
          <Icon name={change >= 0 ? "arrow-up" : "arrow-down"} />{formatPercent(change)}
        </span>
      {/if}
    </div>
  </header>

  <div class="chart">
    {#if series && series.p.length > 1}
      <SparkChart {series} {color} {currency} {themeKey} syncKey="stacked" {onHover} />
    {:else if coinState.unavailable}
      <p class="note">{t("row.unavailable", { source: sourceLabel })}</p>
    {:else if coinState.error}
      <p class="note">{t("row.error")}</p>
    {:else}
      <p class="note">{t("widget.loadingData")}</p>
    {/if}
  </div>

  {#if series && (coinState.result?.converted || coinState.result?.limited || coinState.result?.stale)}
    <footer class="hints">
      {#if coinState.result?.limited}<span class="warn">{t("hint.limited")}</span>{/if}
      {#if coinState.result?.converted}<span>{t("hint.converted")}</span>{/if}
      {#if coinState.result?.stale}<span class="warn">{t("hint.stale")}</span>{/if}
    </footer>
  {/if}
</section>

<style>
  .row {
    display: flex;
    flex-direction: column;
    min-height: 112px;
    flex: 1 1 0;
    transition: opacity 0.2s;
  }

  .row.refreshing {
    opacity: 0.6;
  }

  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .identity {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .identity img,
  .dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    flex: none;
    align-self: center;
  }

  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .symbol {
    color: var(--ink-secondary);
    font-size: 12px;
  }

  .quote {
    display: flex;
    align-items: baseline;
    gap: 6px;
    white-space: nowrap;
  }

  .price {
    font-size: 15px;
    font-weight: 600;
  }

  .change {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    font-size: 12px;
  }

  .change :global(svg) {
    width: 12px;
    height: 12px;
  }

  .chart {
    flex: 1;
    min-height: 64px; /* 20 px of it are the time axis */
    margin-top: 2px;
  }

  .note {
    margin: 10px 0 0;
    color: var(--ink-secondary);
    font-size: 12px;
  }

  .hints {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    font-size: 11px;
    color: var(--ink-secondary);
  }

  .warn {
    color: var(--warn);
  }
</style>
