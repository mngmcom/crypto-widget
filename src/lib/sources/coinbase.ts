import { getJson } from "../http";
import { COINBASE_GRANULARITY, rangeStart } from "../ranges";
import { mergeSeries, normalizeSeries, sliceFrom } from "../series";
import type { CoinRef, Markets, PriceSource, RangeId, Series, SourceHistory } from "../types";

const BASE_URL = "https://api.exchange.coinbase.com";
/** Coinbase rejects requests for more than 300 candles; stay one below to be safe at the edges. */
const MAX_CANDLES = 299;

interface CoinbaseProduct {
  id: string;
  base_currency: string;
  quote_currency: string;
  status: string;
  trading_disabled?: boolean;
}

/** Candle: [time, low, high, open, close, volume], newest first. */
type CoinbaseCandle = [number, number, number, number, number, number];

let marketsPromise: Promise<Markets> | undefined;
let marketsLoadedAt = 0;

/** Splits [start, end] into windows of at most MAX_CANDLES candles, newest window first. */
export function candleWindows(start: number, end: number, granularity: number): Array<[number, number]> {
  const span = MAX_CANDLES * granularity;
  const windows: Array<[number, number]> = [];
  for (let windowEnd = end; windowEnd > start; windowEnd -= span) {
    windows.push([Math.max(start, windowEnd - span), windowEnd]);
  }
  return windows;
}

function iso(seconds: number): string {
  return new Date(seconds * 1000).toISOString();
}

export const coinbase: PriceSource = {
  id: "coinbase",
  nativeQuotes: ["EUR", "USD", "GBP"],

  markets() {
    if (!marketsPromise || Date.now() - marketsLoadedAt > 24 * 3600_000) {
      marketsLoadedAt = Date.now();
      marketsPromise = getJson<CoinbaseProduct[]>(`${BASE_URL}/products`).then((products) => {
        const quotesBySymbol = new Map<string, Set<string>>();
        for (const product of products) {
          if (product.status !== "online") continue;
          const base = product.base_currency.toUpperCase();
          if (!quotesBySymbol.has(base)) quotesBySymbol.set(base, new Set());
          quotesBySymbol.get(base)!.add(product.quote_currency.toUpperCase());
        }
        return { all: false, quotesBySymbol } satisfies Markets;
      });
      marketsPromise.catch(() => (marketsPromise = undefined));
    }
    return marketsPromise;
  },

  async history(coin: CoinRef, quote: string, range: RangeId, previous?: Series): Promise<SourceHistory> {
    const granularity = COINBASE_GRANULARITY[range];
    const now = Math.floor(Date.now() / 1000);
    const start = rangeStart(range, now);
    // For "Max" only load what is missing since the cached series (plus one candle of overlap).
    const incrementalFrom =
      range === "MAX" && previous && previous.t.length > 0 ? previous.t[previous.t.length - 1] - granularity : undefined;
    const fetchFrom = incrementalFrom ?? start;

    const product = `${coin.symbol}-${quote}`;
    const points: Array<[number, number]> = [];
    for (const [windowStart, windowEnd] of candleWindows(fetchFrom, now, granularity)) {
      const url =
        `${BASE_URL}/products/${encodeURIComponent(product)}/candles` +
        `?granularity=${granularity}&start=${iso(windowStart)}&end=${iso(windowEnd)}`;
      const candles = await getJson<CoinbaseCandle[]>(url);
      // An empty window before the newest one means the product did not exist yet: stop paging.
      if (candles.length === 0 && points.length > 0) break;
      for (const candle of candles) points.push([candle[0], candle[4]]);
    }

    const fetched = normalizeSeries(points);
    const series = incrementalFrom !== undefined && previous ? mergeSeries(previous, fetched) : fetched;
    return { series: sliceFrom(series, start) };
  },
};
