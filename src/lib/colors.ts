/**
 * Series colors. Eight validated categorical slots, each with a light-mode and a dark-mode step.
 * A coin keeps its slot (stored in the settings), so colors follow the coin, never its position.
 */
export type ColorSlot = "blue" | "orange" | "aqua" | "yellow" | "magenta" | "green" | "violet" | "red";

/** Names are translated via the i18n keys `color.<slot>`. */
export const COLOR_SLOTS: Record<ColorSlot, { light: string; dark: string }> = {
  blue: { light: "#257de0", dark: "#338ced" },
  orange: { light: "#f47230", dark: "#e76624" },
  aqua: { light: "#00b894", dark: "#00a888" },
  yellow: { light: "#f2a600", dark: "#d28e05" },
  magenta: { light: "#ee7fac", dark: "#e24d8b" },
  green: { light: "#008a17", dark: "#0aac23" },
  violet: { light: "#6a4ce2", dark: "#9887ef" },
  red: { light: "#ec4647", dark: "#eb6263" },
};

/** Brand-like defaults: Bitcoin yellow, Ethereum blue. */
const COIN_DEFAULTS: Record<string, ColorSlot> = {
  bitcoin: "yellow",
  ethereum: "blue",
};

/**
 * Order in which free slots are handed to other coins. Validated with the dataviz palette checker:
 * blue + yellow + aqua stay distinguishable for every pair (also with colour-vision deficiency)
 * in both themes; from the fourth line on the overlay chart relies on end labels and the legend.
 */
const ASSIGN_ORDER: ColorSlot[] = ["aqua", "magenta", "green", "violet", "red", "orange", "blue", "yellow"];

/**
 * Picks a color slot for a newly selected coin: its default if that is not taken by another
 * selected coin, otherwise the first free slot. With more than eight coins slots repeat.
 */
export function assignColor(coinId: string, taken: ColorSlot[]): ColorSlot {
  const preferred = COIN_DEFAULTS[coinId];
  if (preferred && !taken.includes(preferred)) return preferred;
  const free = ASSIGN_ORDER.find((slot) => !taken.includes(slot));
  if (free) return free;
  return preferred ?? ASSIGN_ORDER[taken.length % ASSIGN_ORDER.length];
}

export function colorOf(slot: ColorSlot | undefined, dark: boolean): string {
  const entry = COLOR_SLOTS[slot ?? "blue"] ?? COLOR_SLOTS.blue;
  return dark ? entry.dark : entry.light;
}

/** `#rrggbb` + alpha (0..1) as an rgba() string, for area washes. */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
