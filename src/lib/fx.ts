import { getJson } from "./http";
import type { Series } from "./types";

const BASE_URL = "https://api.frankfurter.dev/v2/rates";

/** Frankfurter v2 returns one row per day and currency pair. */
export interface RateRow {
  date: string;
  base: string;
  quote: string;
  rate: number;
}

/** Stablecoins are treated as their fiat currency. */
const STABLE_TO_FIAT: Record<string, string> = { USDT: "USD", USDC: "USD", EURC: "EUR" };

export function fiatOf(currency: string): string {
  return STABLE_TO_FIAT[currency] ?? currency;
}

const cache = new Map<string, { loadedAt: number; rows: Promise<RateRow[]> }>();
const CACHE_MS = 6 * 3600_000;

function isoDate(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

function loadRows(from: string, to: string, fromDate?: string): Promise<RateRow[]> {
  const key = `${from}|${to}|${fromDate ?? "latest"}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.loadedAt < CACHE_MS) return hit.rows;
  const url = `${BASE_URL}?base=${from}&quotes=${to}` + (fromDate ? `&from=${fromDate}` : "");
  const rows = getJson<RateRow[]>(url);
  cache.set(key, { loadedAt: Date.now(), rows });
  rows.catch(() => cache.delete(key));
  return rows;
}

/**
 * Builds a lookup "Unix seconds -> rate" from daily rows. A timestamp uses the rate of its own day
 * or, on days without a rate, the most recent earlier one (or the earliest one before the series starts).
 */
export function rateLookup(rows: RateRow[]): (seconds: number) => number {
  const days = rows
    .map((row) => ({ day: Date.parse(`${row.date}T00:00:00Z`) / 1000, rate: row.rate }))
    .filter((row) => Number.isFinite(row.day) && row.rate > 0)
    .sort((a, b) => a.day - b.day);
  if (days.length === 0) throw new Error("no exchange rates");
  return (seconds: number) => {
    let lo = 0;
    let hi = days.length - 1;
    if (seconds < days[0].day) return days[0].rate;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (days[mid].day <= seconds) lo = mid;
      else hi = mid - 1;
    }
    return days[lo].rate;
  };
}

export function convertSeries(series: Series, rateAt: (seconds: number) => number): Series {
  return { t: series.t, p: series.t.map((t, i) => series.p[i] * rateAt(t)) };
}

/**
 * Converts a series quoted in `from` into `to` with ECB rates. Short ranges use today's rate,
 * longer ones the daily rate of each point.
 */
export async function convertCurrency(series: Series, from: string, to: string, daily: boolean): Promise<Series> {
  const fromFiat = fiatOf(from);
  if (fromFiat === to || series.t.length === 0) return series;
  const fromDate = daily ? isoDate(series.t[0] - 7 * 86400) : undefined;
  const rows = (await loadRows(fromFiat, to, fromDate)).filter((row) => row.quote === to);
  return convertSeries(series, rateLookup(rows));
}
