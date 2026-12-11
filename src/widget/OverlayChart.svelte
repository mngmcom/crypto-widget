<script lang="ts">
  import uPlot from "uplot";
  import "uplot/dist/uPlot.min.css";
  import { onDestroy, onMount } from "svelte";
  import { formatAxisPrice, formatAxisTime, formatPercent, formatPrice, formatTime } from "../lib/format";
  import type { Fiat, RangeId } from "../lib/types";
  import Icon from "../lib/Icon.svelte";
  import { axisStyle, chartFont, cssVar, drawEndDot, lastIndex, logSplits, valueAt, type OverlayLine } from "./chart";

  let {
    lines,
    currency,
    range,
    themeKey,
  }: { lines: OverlayLine[]; currency: Fiat; range: RangeId; themeKey: string } = $props();

  let container: HTMLDivElement;
  let tooltip: HTMLDivElement;
  let chart: uPlot | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let aligned: uPlot.AlignedData = [[]];
  let hoverIdx = $state<number | null>(null);

  function alignData(): uPlot.AlignedData {
    if (lines.length === 0) return [[]];
    return uPlot.join(lines.map((line) => [line.series.t, line.series.p] as uPlot.AlignedData));
  }

  /** End labels: the ticker beside each line end, skipped where it would collide with another. */
  function drawEndLabels(u: uPlot): void {
    const ratio = devicePixelRatio || 1;
    const surface = cssVar("--surface");
    const ink = cssVar("--ink-secondary");
    const placed: number[] = [];
    const ctx = u.ctx;
    lines.forEach((line, i) => {
      const idx = lastIndex(u.data, i + 1);
      if (idx < 0) return;
      const x = u.valToPos(u.data[0][idx], "x", true);
      const y = u.valToPos(u.data[i + 1][idx] as number, "y", true);
      drawEndDot(u, x, y, line.color, surface);
      if (placed.some((other) => Math.abs(other - y) < 13 * ratio)) return;
      placed.push(y);
      ctx.save();
      ctx.font = chartFont(10 * ratio);
      ctx.fillStyle = ink;
      ctx.textAlign = "left"; // uPlot leaves the axis alignment on the context
      ctx.textBaseline = "middle";
      ctx.fillText(line.symbol, x + 8 * ratio, y);
      ctx.restore();
    });
  }

  function updateTooltip(u: uPlot): void {
    const idx = u.cursor.idx;
    hoverIdx = idx ?? null;
    if (idx === null || idx === undefined || u.cursor.left === undefined || u.cursor.left < 0) {
      tooltip.style.display = "none";
      return;
    }
    // Rebuild with textContent only: coin names come from an API.
    tooltip.replaceChildren();
    const time = document.createElement("div");
    time.className = "tt-time";
    time.textContent = formatTime(u.data[0][idx], range);
    tooltip.append(time);
    lines.forEach((line, i) => {
      const value = valueAt(u.data, i + 1, idx);
      const row = document.createElement("div");
      row.className = "tt-row";
      const key = document.createElement("span");
      key.className = "tt-key";
      key.style.background = line.color;
      const amount = document.createElement("strong");
      amount.textContent = formatPrice(value, currency);
      const name = document.createElement("span");
      name.className = "tt-name";
      name.textContent = line.symbol;
      row.append(key, amount, name);
      tooltip.append(row);
    });
    tooltip.style.display = "block";
    const left = u.cursor.left + u.bbox.left / (devicePixelRatio || 1);
    const flip = left > container.clientWidth / 2;
    tooltip.style.left = flip ? "" : `${left + 12}px`;
    tooltip.style.right = flip ? `${container.clientWidth - left + 12}px` : "";
    tooltip.style.top = "6px";
  }

  function build(): void {
    chart?.destroy();
    aligned = alignData();
    const options: uPlot.Options = {
      width: Math.max(container.clientWidth, 80),
      height: Math.max(container.clientHeight, 60),
      padding: [10, 36, 0, 0],
      legend: { show: false },
      cursor: {
        drag: { x: false, y: false, setScale: false },
        points: { size: 10, width: 2, stroke: () => cssVar("--surface"), fill: (_u, si) => lines[si - 1]?.color ?? "" },
        y: false,
      },
      scales: {
        x: { time: true },
        y: {
          distr: 3,
          log: 10,
          range: (_u, min, max) => (min > 0 && max > 0 ? [min / 1.25, max * 1.25] : [0.01, 1]),
        },
      },
      axes: [
        {
          ...axisStyle(),
          size: 22,
          space: 48,
          values: (_u, splits) => splits.map((s) => formatAxisTime(s, range)),
          grid: { show: false },
        },
        {
          ...axisStyle(),
          size: 62,
          splits: (u) => logSplits(u.scales.y.min ?? 1, u.scales.y.max ?? 10),
          values: (_u, splits) => splits.map((v) => formatAxisPrice(v, currency)),
        },
      ],
      series: [
        {},
        ...lines.map((line) => ({
          label: line.symbol,
          stroke: line.color,
          width: 2,
          points: { show: false },
          spanGaps: true,
        })),
      ],
      hooks: {
        setCursor: [updateTooltip],
        draw: [drawEndLabels],
      },
    };
    chart = new uPlot(options, aligned, container);
  }

  onMount(() => {
    build();
    // Resize in the next frame: resizing inside the observer callback would re-trigger it.
    let frame = 0;
    resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        chart?.setSize({ width: Math.max(container.clientWidth, 80), height: Math.max(container.clientHeight, 60) });
      });
    });
    resizeObserver.observe(container);
    container.addEventListener("mouseleave", () => {
      tooltip.style.display = "none";
      hoverIdx = null;
    });
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
    chart?.destroy();
  });

  // Rebuild when the set of lines, their colors, the theme or the currency change; else swap data.
  let builtFor = "";
  $effect(() => {
    const key = `${lines.map((l) => `${l.id}:${l.color}`).join(",")}|${themeKey}|${currency}|${range}`;
    const next = alignData();
    if (!chart) return;
    if (key !== builtFor) {
      if (builtFor) build();
      builtFor = key;
    } else {
      aligned = next;
      chart.setData(next);
    }
  });

  function legendValue(i: number): number | undefined {
    if (hoverIdx !== null) return valueAt(aligned, i + 1, hoverIdx);
    const p = lines[i].series.p;
    return p[p.length - 1];
  }

  function legendChange(i: number): number | undefined {
    const value = legendValue(i);
    const first = lines[i].series.p[0];
    if (value === undefined || first === undefined) return undefined;
    return ((value - first) / first) * 100;
  }
</script>

<div class="overlay">
  <ul class="legend">
    {#each lines as line, i (line.id)}
      {@const change = legendChange(i)}
      <li>
        <span class="key" style:background={line.color}></span>
        <span class="symbol">{line.symbol}</span>
        <span class="value">{formatPrice(legendValue(i), currency)}</span>
        {#if change !== undefined}
          <span class="change" class:up={change >= 0} class:down={change < 0}>
            <Icon name={change >= 0 ? "arrow-up" : "arrow-down"} />{formatPercent(change)}
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  <div class="plot" bind:this={container}>
    <div class="tooltip" bind:this={tooltip}></div>
  </div>
</div>

<style>
  .overlay {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin: 0 0 6px;
    padding: 0;
    list-style: none;
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }

  .key {
    width: 12px;
    height: 2px;
    border-radius: 1px;
  }

  .symbol {
    color: var(--ink-secondary);
    font-weight: 600;
  }

  .value {
    font-variant-numeric: tabular-nums;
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

  .plot {
    position: relative;
    flex: 1;
    min-height: 60px;
    overflow: hidden;
  }

  /* Taken out of the flow, so the chart never changes the size of its own container. */
  .plot :global(.uplot) {
    position: absolute;
    inset: 0;
  }

  .plot :global(.u-cursor-x) {
    border-right: 1px solid var(--ink-secondary);
    opacity: 0.6;
  }

  .tooltip {
    display: none;
    position: absolute;
    z-index: 5;
    pointer-events: none;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: var(--shadow);
    font-size: 12px;
    white-space: nowrap;
  }

  .tooltip :global(.tt-time) {
    margin-bottom: 3px;
    color: var(--ink-secondary);
  }

  .tooltip :global(.tt-row) {
    display: flex;
    align-items: center;
    gap: 6px;
    line-height: 1.5;
  }

  .tooltip :global(.tt-key) {
    width: 10px;
    height: 2px;
    border-radius: 1px;
  }

  .tooltip :global(strong) {
    font-variant-numeric: tabular-nums;
  }

  .tooltip :global(.tt-name) {
    color: var(--ink-secondary);
  }
</style>
