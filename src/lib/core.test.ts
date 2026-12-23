import { afterEach, describe, expect, it } from "vitest";
import { contrastRatio, DEFAULT_APPEARANCE, normalizeAppearance, normalizeHex, widgetTokens } from "./appearance";
import { currencyName, formatAxisTime, formatMegabytes, formatPercent, formatPrice } from "./format";
import { setLanguage, t } from "./i18n.svelte";
import { tickerOwners, type CatalogCoin } from "./catalog";
import { assignColor } from "./colors";
import { convertSeries, rateLookup } from "./fx";
import { backfill, fallbackQuote, pickQuote } from "./history";
import { MAX_START, rangeStart } from "./ranges";
import { changePercent, mergeSeries, normalizeSeries, sliceFrom } from "./series";
import { compareCoins, selectedCoins, DEFAULT_SETTINGS } from "./settings";
import { candleWindows } from "./sources/coinbase";
import { krakenSymbol } from "./sources/kraken";
import { labelFits, logSplits } from "../widget/chart";

describe("series", () => {
  it("sorts, de-duplicates and drops invalid prices", () => {
    const series = normalizeSeries([
      [30, 3],
      [10, 1],
      [20, 0],
      [10, 1.5],
      [40, NaN],
    ]);
    expect(series).toEqual({ t: [10, 30], p: [1.5, 3] });
  });

  it("merges newer points over older ones and slices by start", () => {
    const merged = mergeSeries({ t: [1, 2, 3], p: [1, 2, 3] }, { t: [3, 4], p: [30, 40] });
    expect(merged).toEqual({ t: [1, 2, 3, 4], p: [1, 2, 30, 40] });
    expect(sliceFrom(merged, 3)).toEqual({ t: [3, 4], p: [30, 40] });
    expect(sliceFrom(merged, 99)).toEqual({ t: [], p: [] });
  });

  it("computes the change over the period", () => {
    expect(changePercent({ t: [1, 2], p: [100, 98.27] })).toBeCloseTo(-1.73);
    expect(changePercent({ t: [1], p: [100] })).toBeUndefined();
  });
});

describe("ranges", () => {
  it("starts Max at 2017-01-01", () => {
    expect(rangeStart("MAX")).toBe(MAX_START);
    expect(new Date(MAX_START * 1000).toISOString()).toBe("2017-01-01T00:00:00.000Z");
  });

  it("computes relative starts", () => {
    expect(rangeStart("24H", 100_000)).toBe(100_000 - 86_400);
  });
});

describe("coinbase paging", () => {
  it("splits a range into windows of at most 299 candles, newest first", () => {
    const day = 86_400;
    const windows = candleWindows(0, 700 * day, day);
    expect(windows).toEqual([
      [401 * day, 700 * day],
      [102 * day, 401 * day],
      [0, 102 * day],
    ]);
    for (const [start, end] of windows) expect((end - start) / day).toBeLessThanOrEqual(299);
  });

  it("needs one request for an hour of minute candles", () => {
    expect(candleWindows(0, 3600, 60)).toHaveLength(1);
  });
});

describe("kraken", () => {
  it("maps Kraken tickers to common ones", () => {
    expect(krakenSymbol("XBT")).toBe("BTC");
    expect(krakenSymbol("XDG")).toBe("DOGE");
    expect(krakenSymbol("ETH")).toBe("ETH");
  });
});

describe("quote selection", () => {
  const markets = {
    all: false as const,
    quotesBySymbol: new Map([
      ["BTC", new Set(["EUR", "USD", "GBP"])],
      ["GRT", new Set(["USD"])],
      ["NEW", new Set(["USDT"])],
    ]),
  };

  it("prefers the wanted currency, then EUR, then USD, then stablecoins", () => {
    expect(pickQuote(markets, "BTC", "GBP")).toBe("GBP");
    expect(pickQuote(markets, "BTC", "CHF")).toBe("EUR");
    expect(pickQuote(markets, "GRT", "EUR")).toBe("USD");
    expect(pickQuote(markets, "NEW", "EUR")).toBe("USDT");
    expect(pickQuote(markets, "XYZ", "EUR")).toBeUndefined();
    expect(pickQuote({ all: true }, "XYZ", "SEK")).toBe("SEK");
  });
});

describe("max backfill", () => {
  it("prepends only the older part of the fallback series", () => {
    const native = { t: [30, 40], p: [3, 4] };
    const older = { t: [10, 20, 30, 40], p: [1, 2, 99, 99] };
    expect(backfill(native, older)).toEqual({ t: [10, 20, 30, 40], p: [1, 2, 3, 4] });
    expect(backfill({ t: [], p: [] }, older)).toEqual(older);
  });

  it("picks a different quote for backfilling", () => {
    const markets = { all: false as const, quotesBySymbol: new Map([["BTC", new Set(["CHF", "EUR", "USD"])]]) };
    expect(fallbackQuote(markets, "BTC", "CHF")).toBe("EUR");
    expect(fallbackQuote(markets, "BTC", "EUR")).toBe("USD");
    expect(fallbackQuote({ all: true }, "BTC", "CHF")).toBeUndefined();
  });
});

describe("fx", () => {
  const rows = [
    { date: "2026-11-27", base: "EUR", quote: "CHF", rate: 0.9 },
    { date: "2026-11-30", base: "EUR", quote: "CHF", rate: 0.95 },
  ];
  const day = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 1000;

  it("uses the rate of the day or the last earlier one", () => {
    const rateAt = rateLookup(rows);
    expect(rateAt(day("2026-11-27"))).toBe(0.9);
    expect(rateAt(day("2026-11-29"))).toBe(0.9); // weekend: Friday's rate
    expect(rateAt(day("2026-11-30"))).toBe(0.95);
    expect(rateAt(day("2026-11-01"))).toBe(0.9); // before the data: earliest rate
  });

  it("converts each point with its rate", () => {
    const series = { t: [day("2026-11-27"), day("2026-11-30")], p: [100, 100] };
    expect(convertSeries(series, rateLookup(rows)).p).toEqual([90, 95]);
  });
});

describe("coin order", () => {
  it("lists favourites first, then by market-cap rank", () => {
    const coins = [
      { id: "a", rank: 1 },
      { id: "b", rank: 5 },
      { id: "c", rank: 3 },
      { id: "d", rank: 0 },
    ];
    const sorted = [...coins].sort((x, y) => compareCoins(x, y, ["b"]));
    expect(sorted.map((c) => c.id)).toEqual(["b", "a", "c", "d"]);
  });

  it("shows the default selection in widget order", () => {
    expect(selectedCoins(DEFAULT_SETTINGS).map((c) => c.symbol)).toEqual(["BTC", "ETH"]);
  });
});

describe("colors", () => {
  it("keeps brand defaults and hands out free validated slots", () => {
    expect(assignColor("bitcoin", [])).toBe("yellow");
    expect(assignColor("ethereum", ["yellow"])).toBe("blue");
    expect(assignColor("solana", ["yellow", "blue"])).toBe("aqua");
    expect(assignColor("bitcoin", ["yellow"])).toBe("aqua");
  });
});

describe("catalog", () => {
  it("gives a ticker to the best-ranked coin", () => {
    const coin = (id: string, symbol: string, rank: number) =>
      ({ id, symbol, rank, name: id, image: "", price: null, change24h: null, marketCap: null }) as CatalogCoin;
    const owners = tickerOwners([coin("bridged-eth", "ETH", 400), coin("ethereum", "ETH", 2)]);
    expect(owners.get("ETH")).toBe("ethereum");
  });
});

describe("i18n", () => {
  afterEach(() => setLanguage("de"));

  it("translates with placeholders in both languages", () => {
    setLanguage("de");
    expect(t("settings.selectedCount", { count: 3 })).toBe("3 ausgewählt");
    expect(t("range.1J")).toBe("1J");
    setLanguage("en");
    expect(t("settings.selectedCount", { count: 3 })).toBe("3 selected");
    expect(t("range.1J")).toBe("1Y");
  });

  it("formats numbers per language", () => {
    setLanguage("de");
    expect(formatPrice(42418.52, "EUR").replace(/\s/g, " ")).toBe("42.418,52 €");
    expect(formatPercent(-1.73)).toBe("1,73 %");
    expect(formatMegabytes(82_475_512)).toBe("82,5 MB");
    setLanguage("en");
    expect(formatPrice(42418.52, "EUR")).toBe("€42,418.52");
    expect(formatPercent(-1.73)).toBe("1.73%");
    expect(formatMegabytes(82_475_512)).toBe("82.5 MB");
    expect(currencyName("CHF")).toBe("Swiss Franc");
  });
});

describe("time axis", () => {
  afterEach(() => setLanguage("de"));
  const newYearsEve = new Date(2025, 11, 31, 14, 30).getTime() / 1000;
  const day = 86_400;

  it("shows clock times up to two days and short dates beyond", () => {
    setLanguage("de");
    expect(formatAxisTime(newYearsEve, 3600)).toBe("14:30");
    expect(formatAxisTime(newYearsEve, day + 300)).toBe("14:30");
    expect(formatAxisTime(newYearsEve, 7 * day)).toBe("31.12.2025");
    expect(formatAxisTime(newYearsEve, 9 * 365 * day)).toBe("31.12.2025");
    setLanguage("en");
    expect(formatAxisTime(newYearsEve, 3600)).toBe("14:30");
    expect(formatAxisTime(newYearsEve, 30 * day)).toBe("31/12/2025");
  });

  it("drops labels that would be cut off at the chart edges", () => {
    expect(labelFits(30, 60, 300)).toBe(true);
    expect(labelFits(29, 60, 300)).toBe(false);
    expect(labelFits(270, 60, 300)).toBe(true);
    expect(labelFits(271, 60, 300)).toBe(false);
  });
});

describe("log axis", () => {
  it("uses 1/2/5 ticks for few decades and powers of ten for many", () => {
    expect(logSplits(900, 9000)).toEqual([1000, 1500, 2000, 3000, 5000, 7000]);
    expect(logSplits(0.03, 50_000)).toEqual([0.1, 1, 10, 100, 1000, 10000]);
  });
});

describe("appearance", () => {
  it("normalizes stored values and fills in defaults", () => {
    const appearance = normalizeAppearance({
      light: { background: "#ABC", opacity: 140, text: "nonsense" },
      dark: { opacity: "35" },
      radius: -4,
    });
    expect(appearance.light).toEqual({ background: "#aabbcc", opacity: 100, text: DEFAULT_APPEARANCE.light.text });
    expect(appearance.dark).toEqual({ ...DEFAULT_APPEARANCE.dark, opacity: 35 });
    expect(appearance.radius).toBe(0);
    expect(normalizeAppearance(undefined)).toEqual(DEFAULT_APPEARANCE);
  });

  it("parses hex colors", () => {
    expect(normalizeHex("5A2A4F")).toBe("#5a2a4f");
    expect(normalizeHex(" #fff ")).toBe("#ffffff");
    expect(normalizeHex("#12345")).toBeUndefined();
    expect(normalizeHex(42)).toBeUndefined();
  });

  it("derives translucent tokens from background, opacity and text color", () => {
    const appearance = normalizeAppearance({
      dark: { background: "#5a2a4f", opacity: 60, text: "#ffffff" },
      radius: 20,
    });
    const tokens = widgetTokens(appearance, "dark");
    expect(tokens["--surface"]).toBe("rgba(90, 42, 79, 0.6)");
    expect(tokens["--surface-solid"]).toBe("#5a2a4f");
    expect(tokens["--ink"]).toBe("#ffffff");
    expect(tokens["--ink-secondary"]).toBe("rgba(255, 255, 255, 0.61)");
    expect(tokens["--radius"]).toBe("20px");
  });

  it("keeps a fully transparent widget clickable", () => {
    const appearance = normalizeAppearance({ light: { opacity: 0 } });
    expect(widgetTokens(appearance, "light")["--surface"]).toBe("rgba(255, 255, 255, 0.01)");
    expect(widgetTokens(appearance, "light")["--card-border"]).toBe("rgba(25, 25, 25, 0)");
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1);
  });
});
