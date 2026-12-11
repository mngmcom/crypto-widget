export type SourceId = "coinbase" | "kraken" | "coingecko";

export type Fiat = "EUR" | "USD" | "GBP" | "CHF" | "SEK" | "NOK" | "DKK" | "PLN" | "CZK" | "HUF";

export type RangeId = "1H" | "24H" | "1W" | "1M" | "1J" | "MAX";

export type ViewMode = "stacked" | "overlay";

export type ThemePreference = "system" | "light" | "dark";

/** A price series: timestamps in Unix seconds (ascending) and prices of equal length. */
export interface Series {
  t: number[];
  p: number[];
}

/** The minimum a price source needs to know about a coin. */
export interface CoinRef {
  /** CoinGecko id, e.g. "bitcoin". */
  id: string;
  /** Upper-case ticker, e.g. "BTC". */
  symbol: string;
}

/** Coin metadata kept in the settings, so the widget works without the catalog. */
export interface CoinMeta extends CoinRef {
  name: string;
  image: string;
  /** Market-cap rank at the time the coin was last seen in the catalog. */
  rank: number;
}

/** Quote currencies a source can price a coin in. `all` means any fiat currency. */
export type Markets = { all: true } | { all: false; quotesBySymbol: Map<string, Set<string>> };

export interface SourceHistory {
  series: Series;
  /** True when the source could not deliver the full range (CoinGecko free plan and "Max"). */
  limited?: boolean;
}

export interface PriceSource {
  id: SourceId;
  /** Fiat currencies the source quotes natively (others are converted). */
  nativeQuotes: readonly Fiat[];
  markets(): Promise<Markets>;
  /**
   * Price history of `coin` quoted in `quote` (a fiat or stablecoin ticker the source supports).
   * `previous` is a cached series of the same request; sources may use it to load only new data.
   */
  history(coin: CoinRef, quote: string, range: RangeId, previous?: Series): Promise<SourceHistory>;
}

export class CoinUnavailableError extends Error {
  constructor(
    public readonly symbol: string,
    public readonly source: SourceId,
  ) {
    super(`${symbol} is not available at ${source}`);
    this.name = "CoinUnavailableError";
  }
}
