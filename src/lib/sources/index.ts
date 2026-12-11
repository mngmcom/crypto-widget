import type { MessageKey } from "../i18n.svelte";
import type { PriceSource, SourceId } from "../types";
import { coinbase } from "./coinbase";
import { coingecko } from "./coingecko";
import { kraken } from "./kraken";

export const SOURCES: Record<SourceId, PriceSource> = { coinbase, kraken, coingecko };

export interface SourceInfo {
  id: SourceId;
  label: string;
  descriptionKey: MessageKey;
}

/** Sources as listed in the settings window. */
export const SOURCE_INFO: SourceInfo[] = [
  { id: "coinbase", label: "Coinbase", descriptionKey: "source.coinbase" },
  { id: "kraken", label: "Kraken", descriptionKey: "source.kraken" },
  { id: "coingecko", label: "CoinGecko", descriptionKey: "source.coingecko" },
];

export function sourceLabel(id: SourceId): string {
  return SOURCE_INFO.find((info) => info.id === id)?.label ?? id;
}
