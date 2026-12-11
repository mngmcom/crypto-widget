import { getJson } from "../http";
import { KRAKEN_INTERVAL, rangeStart } from "../ranges";
import { normalizeSeries, sliceFrom } from "../series";
import type { CoinRef, Markets, PriceSource, RangeId, SourceHistory } from "../types";

const BASE_URL = "https://api.kraken.com/0/public";

/** Kraken uses its own tickers for some assets. */
const KRAKEN_TO_COMMON: Record<string, string> = { XBT: "BTC", XDG: "DOGE" };

interface KrakenResponse<T> {
  error: string[];
  result: T;
}

interface KrakenPair {
  altname: string;
  wsname?: string;
  status?: string;
}

/** OHLC entry: [time, open, high, low, close, vwap, volume, count]; prices are strings. */
type KrakenCandle = [number, string, string, string, string, string, string, number];

let marketsPromise: Promise<Markets> | undefined;
let marketsLoadedAt = 0;
/** "BTC/EUR" -> "XBTEUR" (the pair name the OHLC endpoint accepts). */
const pairNames = new Map<string, string>();

export function krakenSymbol(symbol: string): string {
  return KRAKEN_TO_COMMON[symbol] ?? symbol;
}

async function loadMarkets(): Promise<Markets> {
  const data = await getJson<KrakenResponse<Record<string, KrakenPair>>>(`${BASE_URL}/AssetPairs`);
  if (data.error?.length) throw new Error(data.error.join(", "));
  const quotesBySymbol = new Map<string, Set<string>>();
  pairNames.clear();
  for (const pair of Object.values(data.result)) {
    if (!pair.wsname || (pair.status && pair.status !== "online")) continue;
    const [rawBase, rawQuote] = pair.wsname.split("/");
    if (!rawBase || !rawQuote) continue;
    const base = krakenSymbol(rawBase.toUpperCase());
    const quote = krakenSymbol(rawQuote.toUpperCase());
    if (!quotesBySymbol.has(base)) quotesBySymbol.set(base, new Set());
    quotesBySymbol.get(base)!.add(quote);
    pairNames.set(`${base}/${quote}`, pair.altname);
  }
  return { all: false, quotesBySymbol };
}

export const kraken: PriceSource = {
  id: "kraken",
  nativeQuotes: ["EUR", "USD", "GBP", "CHF"],

  markets() {
    if (!marketsPromise || Date.now() - marketsLoadedAt > 24 * 3600_000) {
      marketsLoadedAt = Date.now();
      marketsPromise = loadMarkets();
      marketsPromise.catch(() => (marketsPromise = undefined));
    }
    return marketsPromise;
  },

  async history(coin: CoinRef, quote: string, range: RangeId): Promise<SourceHistory> {
    await this.markets();
    const pair = pairNames.get(`${coin.symbol}/${quote}`) ?? `${coin.symbol}${quote}`;
    const interval = KRAKEN_INTERVAL[range];
    const url = `${BASE_URL}/OHLC?pair=${encodeURIComponent(pair)}&interval=${interval}`;
    const data = await getJson<KrakenResponse<Record<string, KrakenCandle[] | number>>>(url);
    if (data.error?.length) throw new Error(data.error.join(", "));
    const candles = Object.entries(data.result).find(([key]) => key !== "last")?.[1];
    if (!Array.isArray(candles)) return { series: { t: [], p: [] } };
    const series = normalizeSeries(candles.map((c) => [c[0], Number(c[4])]));
    return { series: sliceFrom(series, rangeStart(range)) };
  },
};
