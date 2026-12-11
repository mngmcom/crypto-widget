import type { Series } from "./types";

/** Sorts by time, drops duplicates (the later entry wins) and non-positive or non-finite prices. */
export function normalizeSeries(points: Array<[number, number]>): Series {
  const byTime = new Map<number, number>();
  for (const [t, p] of points) {
    if (Number.isFinite(t) && Number.isFinite(p) && p > 0) byTime.set(t, p);
  }
  const times = [...byTime.keys()].sort((a, b) => a - b);
  return { t: times, p: times.map((t) => byTime.get(t)!) };
}

/** Keeps only points at or after `start` (Unix seconds). */
export function sliceFrom(series: Series, start: number): Series {
  const i = series.t.findIndex((t) => t >= start);
  if (i === -1) return { t: [], p: [] };
  return { t: series.t.slice(i), p: series.p.slice(i) };
}

/** Merges two series; points of `newer` replace points of `older` at the same time. */
export function mergeSeries(older: Series, newer: Series): Series {
  const points: Array<[number, number]> = older.t.map((t, i) => [t, older.p[i]]);
  newer.t.forEach((t, i) => points.push([t, newer.p[i]]));
  return normalizeSeries(points);
}

export function lastPrice(series: Series): number | undefined {
  return series.p.length ? series.p[series.p.length - 1] : undefined;
}

/** Relative change from the first to the last point, in percent. */
export function changePercent(series: Series): number | undefined {
  if (series.p.length < 2) return undefined;
  const first = series.p[0];
  const last = series.p[series.p.length - 1];
  return ((last - first) / first) * 100;
}
