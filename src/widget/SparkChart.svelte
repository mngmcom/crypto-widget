<script lang="ts">
  import uPlot from "uplot";
  import "uplot/dist/uPlot.min.css";
  import { onDestroy, onMount } from "svelte";
  import { formatAxisPrice } from "../lib/format";
  import type { Fiat, Series } from "../lib/types";
  import { areaFill, axisStyle, cssVar, drawEndDot, timeAxis } from "./chart";

  let {
    series,
    color,
    currency,
    themeKey,
    syncKey,
    onHover,
  }: {
    series: Series;
    color: string;
    currency: Fiat;
    /** Changes when the theme changes, so canvas colors are re-read. */
    themeKey: string;
    /** Charts with the same key share one crosshair. */
    syncKey: string;
    /** Called with the index under the crosshair, or null when the pointer leaves. */
    onHover: (idx: number | null) => void;
  } = $props();

  let container: HTMLDivElement;
  let chart: uPlot | undefined;
  let resizeObserver: ResizeObserver | undefined;

  function data(): uPlot.AlignedData {
    return [series.t, series.p];
  }

  function build(): void {
    chart?.destroy();
    const surface = cssVar("--surface");
    const width = Math.max(container.clientWidth, 50);
    const height = Math.max(container.clientHeight, 30);
    const options: uPlot.Options = {
      width,
      height,
      padding: [6, 4, 0, 0],
      legend: { show: false },
      cursor: {
        sync: { key: syncKey, setSeries: false },
        drag: { x: false, y: false, setScale: false },
        points: {
          size: 10,
          width: 2,
          stroke: () => surface,
          fill: () => color,
        },
        y: false,
      },
      scales: {
        x: { time: true },
        y: {
          range: (_u, min, max) => {
            const pad = (max - min) * 0.1 || Math.abs(max) * 0.01 || 1;
            return [min - pad, max + pad];
          },
        },
      },
      axes: [
        timeAxis(),
        {
          ...axisStyle(),
          side: 1,
          size: 68,
          space: 22,
          gap: 10, // room for the end dot at the right edge of the plot
          values: (_u, splits) => splits.map((v) => formatAxisPrice(v, currency)),
        },
      ],
      series: [
        {},
        {
          stroke: color,
          width: 2,
          fill: areaFill(color),
          points: { show: false },
          spanGaps: true,
        },
      ],
      hooks: {
        setCursor: [(u) => onHover(u.cursor.idx ?? null)],
        draw: [
          (u) => {
            const last = series.t.length - 1;
            if (last < 0) return;
            const x = u.valToPos(series.t[last], "x", true);
            const y = u.valToPos(series.p[last], "y", true);
            drawEndDot(u, x, y, color, surface);
          },
        ],
      },
    };
    chart = new uPlot(options, data(), container);
  }

  onMount(() => {
    build();
    // Resize in the next frame: resizing inside the observer callback would re-trigger it.
    let frame = 0;
    resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        chart?.setSize({ width: Math.max(container.clientWidth, 50), height: Math.max(container.clientHeight, 30) });
      });
    });
    resizeObserver.observe(container);
    container.addEventListener("mouseleave", () => onHover(null));
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
    chart?.destroy();
  });

  // Rebuild on color/theme/currency changes; only swap data when just the prices change.
  let builtFor = "";
  $effect(() => {
    const key = `${color}|${themeKey}|${currency}`;
    if (!container) return;
    if (key !== builtFor) {
      if (builtFor) build();
      builtFor = key;
    }
  });
  $effect(() => {
    const next = data();
    chart?.setData(next);
  });
</script>

<div class="spark" bind:this={container}></div>

<style>
  .spark {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 30px;
    overflow: hidden;
  }

  /* Taken out of the flow, so the chart never changes the size of its own container. */
  .spark :global(.uplot) {
    position: absolute;
    inset: 0;
  }

  .spark :global(.u-cursor-x) {
    border-right: 1px solid var(--ink-secondary);
    opacity: 0.6;
  }
</style>
