import type uPlot from "uplot";
import { withAlpha } from "../lib/colors";
import type { Series } from "../lib/types";

/** One coin in the overlay chart. */
export interface OverlayLine {
  id: string;
  symbol: string;
  name: string;
  color: string;
  series: Series;
}

/** Reads a CSS custom property of the current theme. */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function chartFont(sizePx: number): string {
  return `${sizePx}px system-ui, -apple-system, "Segoe UI", "Noto Sans", sans-serif`;
}

/**
 * Tick values for a log axis: 1/2/5 × 10^n for a few decades, only 10^n for many decades,
 * so the axis never gets crowded.
 */
export function logSplits(min: number, max: number): number[] {
  if (!(min > 0) || !(max > min)) return [];
  const decades = Math.log10(max / min);
  const mantissas = decades <= 1 ? [1, 1.5, 2, 3, 5, 7] : decades <= 3 ? [1, 2, 5] : [1];
  const splits: number[] = [];
  for (let exp = Math.floor(Math.log10(min)); exp <= Math.ceil(Math.log10(max)); exp++) {
    for (const m of mantissas) {
      const value = Number((m * 10 ** exp).toPrecision(12));
      if (value >= min && value <= max) splits.push(value);
    }
  }
  // Beyond ~8 decades (e.g. BTC next to a sub-cent token) every power of ten would crowd the axis.
  if (decades > 8) return splits.filter((_, i) => i % 2 === 0);
  return splits;
}

/** Value of series `seriesIdx` at `idx`, or the last value before it when that point is missing. */
export function valueAt(data: uPlot.AlignedData, seriesIdx: number, idx: number): number | undefined {
  const values = data[seriesIdx] as Array<number | null | undefined>;
  for (let i = Math.min(idx, values.length - 1); i >= 0; i--) {
    const v = values[i];
    if (v !== null && v !== undefined) return v;
  }
  return undefined;
}

/** Index of the last non-empty value of a series. */
export function lastIndex(data: uPlot.AlignedData, seriesIdx: number): number {
  const values = data[seriesIdx] as Array<number | null | undefined>;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null && values[i] !== undefined) return i;
  }
  return -1;
}

/** Vertical wash under a line: the series hue fading from ~16 % to transparent. */
export function areaFill(color: string) {
  return (u: uPlot) => {
    const gradient = u.ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height);
    gradient.addColorStop(0, withAlpha(color, 0.16));
    gradient.addColorStop(1, withAlpha(color, 0));
    return gradient;
  };
}

/** Draws an 8 px end dot with a 2 px ring in the surface color (stays legible on crossings). */
export function drawEndDot(u: uPlot, x: number, y: number, color: string, surface: string): void {
  const ratio = devicePixelRatio || 1;
  const ctx = u.ctx;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 6 * ratio, 0, Math.PI * 2);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 4 * ratio, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Shared axis styling: recessive hairline grid, secondary ink, no tick marks. */
export function axisStyle(): Partial<uPlot.Axis> {
  return {
    stroke: cssVar("--ink-secondary"),
    font: chartFont(10),
    grid: { stroke: cssVar("--grid"), width: 1 },
    ticks: { show: false },
    border: { show: false },
  };
}
