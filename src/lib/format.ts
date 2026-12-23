import { language, locale } from "./i18n.svelte";
import type { Fiat, RangeId } from "./types";

/** Intl formatters are expensive to create; cache them per locale and options. */
const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const loc = locale();
  const key = `${loc}|${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(loc, options);
    numberFormats.set(key, format);
  }
  return format;
}

/** Enough significant digits for cheap coins (0,002922 €), two decimals for the rest. */
function fractionDigits(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 1) return 2;
  if (abs === 0) return 2;
  return Math.min(8, Math.max(2, 1 - Math.floor(Math.log10(abs)) + 2));
}

export function formatPrice(value: number | undefined, currency: Fiat): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const digits = fractionDigits(value);
  return numberFormat({ style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** Compact axis label: 42.000 €, 150.000 € → 150 Tsd. €, 0,043 € … */
export function formatAxisPrice(value: number, currency: Fiat): string {
  const abs = Math.abs(value);
  if (abs >= 100_000) {
    return numberFormat({ style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(value);
  }
  const digits = abs >= 100 ? 0 : fractionDigits(value);
  return numberFormat({ style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: digits }).format(value);
}

/** "1,73 %" in German, "1.73%" in English (unsigned; direction is shown with an arrow). */
export function formatPercent(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const number = numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(value));
  return language() === "de" ? `${number} %` : `${number}%`;
}

export function formatTime(seconds: number, range: RangeId): string {
  const date = new Date(seconds * 1000);
  switch (range) {
    case "1H":
    case "24H":
      return date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
    case "1W":
    case "1M":
      return date.toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    default:
      return date.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "numeric" });
  }
}

/** Charts spanning up to two days (1H, 24H) get clock times on the x-axis, longer ones dates. */
export const CLOCK_AXIS_MAX_SPAN = 2 * 86_400;

/**
 * X-axis label: "14:30" for a chart spanning up to two days, otherwise the short date
 * "31.12.2025". Decided by the span of the data, not the selected range, so a chart that still
 * shows the previous range while new data loads keeps matching labels.
 */
export function formatAxisTime(seconds: number, spanSeconds: number): string {
  const date = new Date(seconds * 1000);
  if (spanSeconds <= CLOCK_AXIS_MAX_SPAN) {
    return date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
}

/** Download size: "78,7 MB" in German, "78.7 MB" in English. */
export function formatMegabytes(bytes: number): string {
  return `${numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1_000_000)} MB`;
}

/** Localized currency name, e.g. "Schweizer Franken" / "Swiss Franc". */
export function currencyName(code: Fiat): string {
  try {
    return new Intl.DisplayNames([locale()], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}
