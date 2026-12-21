import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { load, type Store } from "@tauri-apps/plugin-store";
import { DEFAULT_APPEARANCE, normalizeAppearance, type Appearance } from "./appearance";
import type { ColorSlot } from "./colors";
import { detectLanguage, type Language } from "./i18n.svelte";
import type { CoinMeta, Fiat, RangeId, SourceId, ThemePreference, ViewMode } from "./types";

export interface Settings {
  /** UI language; defaults to the system language. */
  language: Language;
  source: SourceId;
  currency: Fiat;
  theme: ThemePreference;
  /** Widget background, text color and corner radius per theme. */
  appearance: Appearance;
  view: ViewMode;
  range: RangeId;
  /** Locked widget: it cannot be moved or resized; buttons, charts and loading keep working. */
  locked: boolean;
  /** CoinGecko ids of the coins shown in the widget. */
  selected: string[];
  /** CoinGecko ids of favourite coins (always listed first). */
  favorites: string[];
  /** Metadata of selected and favourite coins, so the widget works without the catalog. */
  coins: Record<string, CoinMeta>;
  /** Fixed color per coin id: a coin keeps its color when other coins are added or removed. */
  colors: Record<string, ColorSlot>;
  /** Optional free CoinGecko demo API key. */
  coingeckoKey: string;
}

export const DEFAULT_SETTINGS: Settings = {
  language: detectLanguage(),
  source: "coinbase",
  currency: "EUR",
  theme: "system",
  appearance: DEFAULT_APPEARANCE,
  view: "stacked",
  range: "24H",
  locked: false,
  selected: ["bitcoin", "ethereum"],
  favorites: ["bitcoin", "ethereum"],
  coins: {
    bitcoin: { id: "bitcoin", symbol: "BTC", name: "Bitcoin", image: "", rank: 1 },
    ethereum: { id: "ethereum", symbol: "ETH", name: "Ethereum", image: "", rank: 2 },
  },
  colors: { bitcoin: "yellow", ethereum: "blue" },
  coingeckoKey: "",
};

/** Selectable currencies; names come localized from Intl (see `currencyName`). */
export const CURRENCIES: Fiat[] = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF"];

const STORE_FILE = "settings.json";
const CHANGED_EVENT = "settings-changed";

interface ChangePayload {
  key: keyof Settings;
  value: unknown;
}

let storePromise: Promise<Store> | undefined;

function store(): Promise<Store> {
  storePromise ??= load(STORE_FILE, { defaults: {}, autoSave: false });
  return storePromise;
}

export async function loadSettings(): Promise<Settings> {
  const s = await store();
  const settings = structuredClone(DEFAULT_SETTINGS);
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof Settings>) {
    const value = await s.get(key);
    if (value !== undefined && value !== null) (settings as unknown as Record<string, unknown>)[key] = value;
  }
  // Stored by an older or newer version, or edited by hand: fill in what is missing.
  settings.appearance = normalizeAppearance(settings.appearance);
  return settings;
}

/**
 * Persists one setting and tells all windows about it. Each key is stored separately, so the
 * widget (range, view) and the settings window (everything else) never overwrite each other.
 */
export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const s = await store();
  // Svelte state proxies are not serialisable through IPC; send a plain copy.
  const plain = JSON.parse(JSON.stringify(value)) as Settings[K];
  await s.set(key, plain);
  await s.save();
  await emit(CHANGED_EVENT, { key, value: plain } satisfies ChangePayload);
}

/** Calls `handler` whenever any window changed a setting (including this one). */
export function onSettingChanged(handler: <K extends keyof Settings>(key: K, value: Settings[K]) => void): Promise<UnlistenFn> {
  return listen<ChangePayload>(CHANGED_EVENT, (event) => {
    handler(event.payload.key, event.payload.value as Settings[keyof Settings]);
  });
}

/** Sort order of the coin list and of the widget: favourites first, then by market-cap rank. */
export function compareCoins(a: { id: string; rank: number }, b: { id: string; rank: number }, favorites: string[]): number {
  const favA = favorites.includes(a.id) ? 0 : 1;
  const favB = favorites.includes(b.id) ? 0 : 1;
  if (favA !== favB) return favA - favB;
  return (a.rank || Number.MAX_SAFE_INTEGER) - (b.rank || Number.MAX_SAFE_INTEGER);
}

/** The coins to show in the widget, in display order. */
export function selectedCoins(settings: Settings): CoinMeta[] {
  return settings.selected
    .map((id) => settings.coins[id])
    .filter((coin): coin is CoinMeta => coin !== undefined)
    .sort((a, b) => compareCoins(a, b, settings.favorites));
}
