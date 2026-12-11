import { cacheKey, readCache, writeCache } from "./cache";
import { convertCurrency } from "./fx";
import { MAX_START, refreshIntervalMs } from "./ranges";
import { SOURCES } from "./sources";
import { CoinUnavailableError, type CoinRef, type Fiat, type Markets, type RangeId, type Series, type SourceId } from "./types";

export interface HistoryResult {
  series: Series;
  /** True when prices were converted from another currency with ECB rates. */
  converted: boolean;
  /** True when the source could not deliver the full range. */
  limited: boolean;
  fetchedAt: number;
  /** True when the data comes from the cache because loading failed. */
  stale: boolean;
}

/** Quotes to fall back on when the wanted fiat currency is not traded, best first. */
const FALLBACK_QUOTES = ["EUR", "USD", "USDC", "USDT"];

/** Picks the quote currency to request: the wanted one if traded, otherwise the best fallback. */
export function pickQuote(markets: Markets, symbol: string, wanted: Fiat): string | undefined {
  if (markets.all) return wanted;
  const quotes = markets.quotesBySymbol.get(symbol);
  if (!quotes) return undefined;
  if (quotes.has(wanted)) return wanted;
  return FALLBACK_QUOTES.find((quote) => quotes.has(quote));
}

/** A "Max" series starting this much later than MAX_START is backfilled from another quote. */
const BACKFILL_GAP_S = 180 * 86400;

/** Another quote currency of `symbol` than `used`, for backfilling old history. */
export function fallbackQuote(markets: Markets, symbol: string, used: string): string | undefined {
  if (markets.all) return undefined;
  const quotes = markets.quotesBySymbol.get(symbol);
  return FALLBACK_QUOTES.find((quote) => quote !== used && quotes?.has(quote));
}

/** Prepends the part of `older` that lies before the first point of `native`. */
export function backfill(native: Series, older: Series): Series {
  if (native.t.length === 0) return older;
  const first = native.t[0];
  const head = older.t.findIndex((t) => t >= first);
  const end = head === -1 ? older.t.length : head;
  return { t: [...older.t.slice(0, end), ...native.t], p: [...older.p.slice(0, end), ...native.p] };
}

/** Whether `symbol` can be shown with `source` (in any currency, converting if needed). */
export async function isAvailable(sourceId: SourceId, symbol: string): Promise<boolean> {
  const markets = await SOURCES[sourceId].markets();
  return pickQuote(markets, symbol, "EUR") !== undefined;
}

/**
 * Loads the price history of a coin, served from the cache while it is fresh.
 * When loading fails and a cached copy exists, the cached copy is returned with `stale: true`.
 */
export async function loadHistory(
  sourceId: SourceId,
  coin: CoinRef,
  currency: Fiat,
  range: RangeId,
  options: { force?: boolean } = {},
): Promise<HistoryResult> {
  const key = cacheKey(sourceId, coin.symbol, coin.id, currency, range);
  const cached = readCache(key);
  if (cached && !options.force && Date.now() - cached.fetchedAt < refreshIntervalMs(range)) {
    return { ...cached, stale: false };
  }

  try {
    const source = SOURCES[sourceId];
    const markets = await source.markets();
    const quote = pickQuote(markets, coin.symbol, currency);
    if (!quote) throw new CoinUnavailableError(coin.symbol, sourceId);

    // Incremental "Max" loading needs the cached series in the source's own currency.
    const previous = quote === currency ? cached?.series : undefined;
    const { series: raw, limited = false } = await source.history(coin, quote, range, previous);
    const daily = range !== "1H" && range !== "24H";
    let series = quote === currency ? raw : await convertCurrency(raw, quote, currency, daily);
    let converted = quote !== currency;

    // A native pair can be much younger than the coin (BTC/CHF on Kraken: 2020). For "Max" the
    // older part then comes from another quote currency, converted with ECB rates.
    const fallback = fallbackQuote(markets, coin.symbol, quote);
    if (range === "MAX" && fallback && (series.t[0] ?? Infinity) - MAX_START > BACKFILL_GAP_S) {
      try {
        const older = await source.history(coin, fallback, range);
        series = backfill(series, await convertCurrency(older.series, fallback, currency, true));
        converted = true;
      } catch (error) {
        console.warn(`backfilling ${coin.symbol} from ${fallback} failed`, error);
      }
    }

    const entry = { fetchedAt: Date.now(), series, converted, limited };
    writeCache(key, entry);
    return { ...entry, stale: false };
  } catch (error) {
    if (cached && !(error instanceof CoinUnavailableError)) return { ...cached, stale: true };
    throw error;
  }
}
