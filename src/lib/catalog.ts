import { fetchMarketsPage, type CoinGeckoMarket } from "./sources/coingecko";
import type { CoinMeta, Fiat } from "./types";

/** A row of the coin list in the settings window. */
export interface CatalogCoin extends CoinMeta {
  price: number | null;
  change24h: number | null;
  marketCap: number | null;
}

const PAGES = 2; // 2 × 250 = top 500 by market cap
const STORAGE_KEY = "crypto-widget:catalog:";
const FRESH_MS = 15 * 60_000;

interface StoredCatalog {
  loadedAt: number;
  coins: CatalogCoin[];
}

export function toCatalogCoin(market: CoinGeckoMarket): CatalogCoin {
  return {
    id: market.id,
    symbol: market.symbol.toUpperCase(),
    name: market.name,
    image: market.image,
    rank: market.market_cap_rank ?? 0,
    price: market.current_price,
    change24h: market.price_change_percentage_24h,
    marketCap: market.market_cap,
  };
}

/**
 * Coins with the same ticker exist (bridged tokens, copies). Within the ranking the coin with the
 * best market-cap rank owns the ticker; exchanges list that one.
 */
export function tickerOwners(coins: CatalogCoin[]): Map<string, string> {
  const owners = new Map<string, { id: string; rank: number }>();
  for (const coin of coins) {
    const rank = coin.rank || Number.MAX_SAFE_INTEGER;
    const current = owners.get(coin.symbol);
    if (!current || rank < current.rank) owners.set(coin.symbol, { id: coin.id, rank });
  }
  return new Map([...owners].map(([symbol, owner]) => [symbol, owner.id]));
}

function readStored(currency: Fiat): StoredCatalog | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY + currency);
    return raw ? (JSON.parse(raw) as StoredCatalog) : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(currency: Fiat, coins: CatalogCoin[]): void {
  try {
    localStorage.setItem(STORAGE_KEY + currency, JSON.stringify({ loadedAt: Date.now(), coins }));
  } catch {
    /* not critical */
  }
}

/**
 * Loads the market-cap ranking. Calls `onUpdate` with the cached list first (if any) and again after
 * each loaded page, so the list appears quickly even with CoinGecko's keyless rate limit.
 */
export async function loadCatalog(
  currency: Fiat,
  onUpdate: (coins: CatalogCoin[], complete: boolean) => void,
  options: { force?: boolean } = {},
): Promise<void> {
  const stored = readStored(currency);
  if (stored) {
    onUpdate(stored.coins, false);
    if (!options.force && Date.now() - stored.loadedAt < FRESH_MS) {
      onUpdate(stored.coins, true);
      return;
    }
  }

  const coins: CatalogCoin[] = [];
  for (let page = 1; page <= PAGES; page++) {
    const markets = await fetchMarketsPage(currency, page);
    coins.push(...markets.map(toCatalogCoin));
    const complete = page === PAGES || markets.length === 0;
    // Until all pages are in, keep showing the rest of the cached list below the fresh part.
    const merged = complete || !stored ? coins : [...coins, ...stored.coins.filter((c) => !coins.some((n) => n.id === c.id))];
    onUpdate(merged, complete);
    if (complete) break;
  }
  writeStored(currency, coins);
}
