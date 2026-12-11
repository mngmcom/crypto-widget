import { getJson, setHostSpacing } from "../http";
import { COINGECKO_DAYS, rangeStart } from "../ranges";
import { normalizeSeries, sliceFrom } from "../series";
import type { CoinRef, Fiat, Markets, PriceSource, RangeId, SourceHistory } from "../types";

export const COINGECKO_HOST = "api.coingecko.com";
const BASE_URL = `https://${COINGECKO_HOST}/api/v3`;

let demoKey = "";

/** Sets the optional free demo API key; it raises the rate limit from ~5 to 30+ calls per minute. */
export function setCoinGeckoKey(key: string): void {
  demoKey = key.trim();
  setHostSpacing(COINGECKO_HOST, demoKey ? 2_100 : 13_000);
}

export function coinGeckoHeaders(): Record<string, string> {
  return demoKey ? { "x-cg-demo-api-key": demoKey } : {};
}

export interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  price_change_percentage_24h: number | null;
}

/** One page (up to 250 coins) of the market-cap ranking. */
export function fetchMarketsPage(currency: Fiat, page: number, perPage = 250): Promise<CoinGeckoMarket[]> {
  const url =
    `${BASE_URL}/coins/markets?vs_currency=${currency.toLowerCase()}` +
    `&order=market_cap_desc&per_page=${perPage}&page=${page}`;
  return getJson<CoinGeckoMarket[]>(url, coinGeckoHeaders());
}

interface MarketChart {
  prices: Array<[number, number]>;
}

export const coingecko: PriceSource = {
  id: "coingecko",
  nativeQuotes: ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF"],

  async markets(): Promise<Markets> {
    return { all: true };
  },

  async history(coin: CoinRef, quote: string, range: RangeId): Promise<SourceHistory> {
    const days = COINGECKO_DAYS[range];
    const url =
      `${BASE_URL}/coins/${encodeURIComponent(coin.id)}/market_chart` +
      `?vs_currency=${quote.toLowerCase()}&days=${days}`;
    const chart = await getJson<MarketChart>(url, coinGeckoHeaders());
    const series = normalizeSeries(chart.prices.map(([ms, price]) => [Math.floor(ms / 1000), price]));
    // The free plan stops at 365 days, so "Max" is limited to one year.
    const start = range === "MAX" ? 0 : rangeStart(range);
    return { series: sliceFrom(series, start), limited: range === "MAX" };
  },
};
