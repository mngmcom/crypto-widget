import type { RangeId } from "./types";

/** Labels are translated via the i18n keys `range.<id>` (1J in German, 1Y in English). */
export const RANGES: readonly RangeId[] = ["1H", "24H", "1W", "1M", "1J", "MAX"];

const HOUR = 3600;
const DAY = 24 * HOUR;

/** 2017-01-01T00:00:00Z: "Max" never reaches further back than this. */
export const MAX_START = 1483228800;

/** Length of a range in seconds; for "MAX" the time since MAX_START. */
export function rangeSeconds(range: RangeId, now = Date.now() / 1000): number {
  switch (range) {
    case "1H":
      return HOUR;
    case "24H":
      return DAY;
    case "1W":
      return 7 * DAY;
    case "1M":
      return 30 * DAY;
    case "1J":
      return 365 * DAY;
    case "MAX":
      return now - MAX_START;
  }
}

export function rangeStart(range: RangeId, now = Date.now() / 1000): number {
  return range === "MAX" ? MAX_START : now - rangeSeconds(range, now);
}

/** How long fetched data of a range stays fresh, in milliseconds. */
export function refreshIntervalMs(range: RangeId): number {
  switch (range) {
    case "1H":
    case "24H":
      return 60_000;
    case "1W":
    case "1M":
      return 5 * 60_000;
    case "1J":
    case "MAX":
      return 60 * 60_000;
  }
}

/** Coinbase candle granularity in seconds per range. */
export const COINBASE_GRANULARITY: Record<RangeId, number> = {
  "1H": 60,
  "24H": 300,
  "1W": 3600,
  "1M": 21600,
  "1J": 86400,
  MAX: 86400,
};

/** Kraken OHLC interval in minutes per range (Kraken returns at most 720 candles). */
export const KRAKEN_INTERVAL: Record<RangeId, number> = {
  "1H": 1,
  "24H": 5,
  "1W": 60,
  "1M": 240,
  "1J": 1440,
  MAX: 10080,
};

/** CoinGecko `days` parameter per range. The free plan allows at most 365 days. */
export const COINGECKO_DAYS: Record<RangeId, number> = {
  "1H": 1,
  "24H": 1,
  "1W": 7,
  "1M": 30,
  "1J": 365,
  MAX: 365,
};
