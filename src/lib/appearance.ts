/**
 * Widget appearance: background color, background opacity and text color per theme (light and
 * dark), plus one corner radius. The widget derives its color tokens from these values, so the
 * secondary text, grid lines and borders always fit the chosen text color.
 */

export type ResolvedTheme = "light" | "dark";

export interface ThemeAppearance {
  /** `#rrggbb` */
  background: string;
  /** Background opacity in percent (0–100). Text and charts stay fully opaque. */
  opacity: number;
  /** `#rrggbb` */
  text: string;
}

export interface Appearance {
  light: ThemeAppearance;
  dark: ThemeAppearance;
  /** Corner radius of the widget in px. */
  radius: number;
}

export const RADIUS_MIN = 0;
export const RADIUS_MAX = 32;

export const DEFAULT_APPEARANCE: Appearance = {
  light: { background: "#ffffff", opacity: 100, text: "#191919" },
  dark: { background: "#191919", opacity: 100, text: "#efefef" },
  radius: 14,
};

/**
 * Alpha of the derived tokens over the text color, per theme. With the default colors they give
 * the values of the built-in palette (secondary #666666 / #9c9c9c, grid #e7e7e7 / #303030).
 */
const DERIVED_ALPHA: Record<ResolvedTheme, { secondary: number; grid: number; border: number; hover: number; pill: number }> = {
  light: { secondary: 0.665, grid: 0.1, border: 0.1, hover: 0.05, pill: 0.07 },
  dark: { secondary: 0.61, grid: 0.11, border: 0.1, hover: 0.07, pill: 0.085 },
};

/**
 * Lowest background alpha actually painted. Fully transparent pixels can let mouse clicks through
 * to the desktop (Windows layered windows), which would make the widget impossible to drag;
 * 1 % is invisible but keeps the whole card clickable.
 */
const MIN_PAINTED_ALPHA = 0.01;

const HEX = /^#[0-9a-f]{6}$/;

/** `#RGB` or `#RRGGBB` (with or without `#`, any case) as lower-case `#rrggbb`; otherwise undefined. */
export function normalizeHex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  let hex = value.trim().toLowerCase();
  if (!hex.startsWith("#")) hex = `#${hex}`;
  if (/^#[0-9a-f]{3}$/.test(hex)) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  return HEX.test(hex) ? hex : undefined;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)));
}

function normalizeTheme(raw: unknown, fallback: ThemeAppearance): ThemeAppearance {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof ThemeAppearance, unknown>>;
  return {
    background: normalizeHex(value.background) ?? fallback.background,
    opacity: clampNumber(value.opacity, 0, 100, fallback.opacity),
    text: normalizeHex(value.text) ?? fallback.text,
  };
}

/** A complete, valid appearance from stored data (missing or broken values get the defaults). */
export function normalizeAppearance(raw: unknown): Appearance {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Appearance, unknown>>;
  return {
    light: normalizeTheme(value.light, DEFAULT_APPEARANCE.light),
    dark: normalizeTheme(value.dark, DEFAULT_APPEARANCE.dark),
    radius: clampNumber(value.radius, RADIUS_MIN, RADIUS_MAX, DEFAULT_APPEARANCE.radius),
  };
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

/** WCAG contrast ratio of two opaque colors (1–21). */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = rgb(hex).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** CSS custom properties of the widget for one theme. Values are plain rgba() so canvas can use them. */
export function widgetTokens(appearance: Appearance, theme: ResolvedTheme): Record<string, string> {
  const style = appearance[theme];
  const alpha = DERIVED_ALPHA[theme];
  const opacity = style.opacity / 100;
  return {
    "--surface": rgba(style.background, Math.max(opacity, MIN_PAINTED_ALPHA)),
    "--surface-solid": style.background,
    "--ink": style.text,
    "--ink-secondary": rgba(style.text, alpha.secondary),
    "--grid": rgba(style.text, alpha.grid),
    "--border": rgba(style.text, alpha.border),
    // The card outline fades out together with the background.
    "--card-border": rgba(style.text, alpha.border * opacity),
    "--hover": rgba(style.text, alpha.hover),
    "--pill": rgba(style.text, alpha.pill),
    "--radius": `${appearance.radius}px`,
  };
}

/** Writes the tokens onto `<html>` (inline, so they win over the theme stylesheet). */
export function applyWidgetAppearance(appearance: Appearance, theme: ResolvedTheme): void {
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(widgetTokens(appearance, theme))) root.setProperty(name, value);
}
