/**
 * UI texts in German and English. `t()` reads reactive state, so templates update immediately
 * when the language changes.
 */
export type Language = "de" | "en";

export const LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: "de", label: "Deutsch" },
  { id: "en", label: "English" },
];

const de = {
  "app.name": "Krypto",

  "widget.loading": "lädt …",
  "widget.offline": "offline",
  "widget.offlineSince": "offline · Stand {time}",
  "widget.showOverlay": "Übereinander anzeigen",
  "widget.showStacked": "Untereinander anzeigen",
  "widget.reload": "Neu laden",
  "widget.settings": "Einstellungen",
  "widget.noCoins": "Keine Kryptowerte ausgewählt.",
  "widget.chooseCoins": "Kryptowerte auswählen",
  "widget.loadingData": "Lädt …",
  "widget.noData": "Keine Kursdaten verfügbar.",
  "widget.notAt": "Nicht bei {source}: {coins}",
  "widget.resize": "Größe ändern",
  "widget.lock": "Widget sperren (nicht verschiebbar)",
  "widget.unlock": "Widget entsperren",
  "widget.range": "Zeitraum",

  "hint.limited": "Max: nur 1 Jahr (CoinGecko gratis)",
  "hint.converted": "umgerechnet (EZB-Kurs)",
  "hint.partlyConverted": "teils umgerechnet (EZB-Kurs)",
  "hint.stale": "offline – letzter Stand",

  "row.unavailable": "Nicht bei {source} verfügbar. Andere Quelle in den Einstellungen wählen.",
  "row.error": "Kurse konnten nicht geladen werden.",

  "range.1H": "1H",
  "range.24H": "24H",
  "range.1W": "1W",
  "range.1M": "1M",
  "range.1J": "1J",
  "range.MAX": "Max",

  "settings.windowTitle": "Krypto-Widget – Einstellungen",
  "settings.language": "Sprache · Language",
  "settings.source": "Datenquelle",
  "settings.default": "Standard",
  "source.coinbase": "Kurse wie in der Coinbase-App. EUR, USD und GBP direkt, Max ab 2017.",
  "source.kraken": "EUR, USD, GBP und CHF direkt, Max ab 2017.",
  "source.coingecko": "Die meisten Coins und alle Währungen direkt. Gratis zeigt „Max“ nur 1 Jahr.",
  "settings.apiKey": "CoinGecko-API-Key",
  "settings.apiKeyHint": "(optional, kostenloser „Demo“-Key, lädt die Coin-Liste schneller)",
  "settings.currency": "Währung",
  "settings.converted": "{source} handelt nicht in {currency}: Kurse werden mit EZB-Kursen umgerechnet.",
  "settings.tabs": "Einstellungsbereiche",
  "settings.tabGeneral": "Allgemein",
  "settings.tabDesign": "Design",
  "design.base": "Grunddesign",
  "design.systemHint": "Das Widget folgt dem System und wechselt zwischen deinen Einstellungen für Hell und Dunkel.",
  "design.fixedHint": "Die Einstellungen gelten für das Widget; dieses Fenster bleibt im Grunddesign.",
  "design.active": "gerade aktiv",
  "design.background": "Hintergrundfarbe",
  "design.opacity": "Deckkraft des Hintergrunds",
  "design.text": "Schriftfarbe",
  "design.hex": "{name} als Hex-Wert",
  "design.lowContrast": "Geringer Kontrast: Die Schrift ist schwer lesbar.",
  "design.preview": "Vorschau",
  "design.radius": "Radius der Ecken",
  "design.resetTheme": "Zurücksetzen",
  "design.resetAll": "Alle Design-Einstellungen zurücksetzen",
  "theme.system": "System",
  "theme.light": "Hell",
  "theme.dark": "Dunkel",
  "settings.charts": "Diagramme",
  "view.stacked": "Untereinander",
  "view.overlay": "Übereinander",
  "settings.autostart": "Beim Anmelden automatisch starten",
  "settings.autostartDevBuild": "nur in der installierten Version",
  "settings.locked": "Widget sperren",
  "settings.lockedHint": "nicht verschieben, keine Größe ändern",
  "settings.coins": "Kryptowerte",
  "settings.selectedCount": "{count} ausgewählt",
  "settings.search": "Suchen (Name oder Kürzel)",
  "settings.searchLabel": "Kryptowerte suchen",
  "settings.orderHint": "★ Favoriten stehen immer oben, danach nach Marktkapitalisierung.",
  "settings.listLoading": "Liste wird geladen …",
  "settings.availabilityUnknown": "Verfügbarkeit bei {source} unbekannt.",
  "settings.catalogError": "Die Coin-Liste konnte nicht geladen werden.",
  "settings.retry": "Erneut versuchen",
  "settings.footer": "Kurse: {source} · Ranking: CoinGecko · Wechselkurse: EZB über Frankfurter",

  "update.checking": "Suche nach Updates …",
  "update.latest": "Das Widget ist aktuell.",
  "update.latestHint": "Es ist keine neuere Version verfügbar.",
  "update.available": "Version {version} ist verfügbar",
  "update.installed": "Installiert ist Version {version}.",
  "update.restartHint": "Das Widget startet nach der Installation neu. Deine Einstellungen bleiben erhalten.",
  "update.notInstallable": "Diese Kopie kann sich nicht selbst aktualisieren. Download:",
  "update.install": "Jetzt installieren",
  "update.later": "Später",
  "update.cancel": "Abbrechen",
  "update.close": "Schließen",
  "update.downloading": "Wird heruntergeladen …",
  "update.installing": "Wird installiert, das Widget startet gleich neu …",
  "update.checkFailed": "Die Suche nach Updates ist fehlgeschlagen.",
  "update.checkFailedHint": "Bitte prüfe die Internetverbindung.",
  "update.installFailed": "Das Update konnte nicht installiert werden.",
  "update.installFailedHint": "Die bisherige Version bleibt installiert. Manueller Download:",

  "coin.favoriteAdd": "Als Favorit markieren",
  "coin.favoriteRemove": "Favorit entfernen",
  "coin.favoriteAddFor": "{name} als Favorit markieren",
  "coin.favoriteRemoveFor": "{name}: Favorit entfernen",
  "coin.notAt": "nicht bei {source}",
  "coin.changeColor": "Farbe ändern",
  "coin.changeColorFor": "Farbe für {name} ändern",
  "coin.color": "Farbe",

  "color.blue": "Blau",
  "color.orange": "Orange",
  "color.aqua": "Türkis",
  "color.yellow": "Gelb",
  "color.magenta": "Magenta",
  "color.green": "Grün",
  "color.violet": "Violett",
  "color.red": "Rot",
} as const;

export type MessageKey = keyof typeof de;

const en: Record<MessageKey, string> = {
  "app.name": "Crypto",

  "widget.loading": "loading …",
  "widget.offline": "offline",
  "widget.offlineSince": "offline · as of {time}",
  "widget.showOverlay": "Show overlaid",
  "widget.showStacked": "Show stacked",
  "widget.reload": "Reload",
  "widget.settings": "Settings",
  "widget.noCoins": "No cryptocurrencies selected.",
  "widget.chooseCoins": "Choose cryptocurrencies",
  "widget.loadingData": "Loading …",
  "widget.noData": "No price data available.",
  "widget.notAt": "Not on {source}: {coins}",
  "widget.resize": "Resize",
  "widget.lock": "Lock widget (cannot be moved)",
  "widget.unlock": "Unlock widget",
  "widget.range": "Time range",

  "hint.limited": "Max: 1 year only (CoinGecko free)",
  "hint.converted": "converted (ECB rate)",
  "hint.partlyConverted": "partly converted (ECB rate)",
  "hint.stale": "offline – last known data",

  "row.unavailable": "Not available on {source}. Choose another source in the settings.",
  "row.error": "Prices could not be loaded.",

  "range.1H": "1H",
  "range.24H": "24H",
  "range.1W": "1W",
  "range.1M": "1M",
  "range.1J": "1Y",
  "range.MAX": "Max",

  "settings.windowTitle": "Crypto Widget – Settings",
  "settings.language": "Language · Sprache",
  "settings.source": "Data source",
  "settings.default": "default",
  "source.coinbase": "Same prices as the Coinbase app. EUR, USD and GBP directly, Max since 2017.",
  "source.kraken": "EUR, USD, GBP and CHF directly, Max since 2017.",
  "source.coingecko": "Most coins and all currencies directly. The free plan limits “Max” to 1 year.",
  "settings.apiKey": "CoinGecko API key",
  "settings.apiKeyHint": "(optional, free “Demo” key, loads the coin list faster)",
  "settings.currency": "Currency",
  "settings.converted": "{source} does not trade in {currency}: prices are converted with ECB rates.",
  "settings.tabs": "Settings sections",
  "settings.tabGeneral": "General",
  "settings.tabDesign": "Appearance",
  "design.base": "Base theme",
  "design.systemHint": "The widget follows the system and switches between your light and dark settings.",
  "design.fixedHint": "These settings apply to the widget; this window keeps the base theme.",
  "design.active": "active now",
  "design.background": "Background colour",
  "design.opacity": "Background opacity",
  "design.text": "Text colour",
  "design.hex": "{name} as hex value",
  "design.lowContrast": "Low contrast: the text is hard to read.",
  "design.preview": "Preview",
  "design.radius": "Corner radius",
  "design.resetTheme": "Reset",
  "design.resetAll": "Reset all appearance settings",
  "theme.system": "System",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "settings.charts": "Charts",
  "view.stacked": "Stacked",
  "view.overlay": "Overlaid",
  "settings.autostart": "Start automatically at login",
  "settings.autostartDevBuild": "only in the installed version",
  "settings.locked": "Lock the widget",
  "settings.lockedHint": "no moving or resizing",
  "settings.coins": "Cryptocurrencies",
  "settings.selectedCount": "{count} selected",
  "settings.search": "Search (name or ticker)",
  "settings.searchLabel": "Search cryptocurrencies",
  "settings.orderHint": "★ Favourites always come first, then by market cap.",
  "settings.listLoading": "Loading list …",
  "settings.availabilityUnknown": "Availability on {source} unknown.",
  "settings.catalogError": "The coin list could not be loaded.",
  "settings.retry": "Try again",
  "settings.footer": "Prices: {source} · Ranking: CoinGecko · Exchange rates: ECB via Frankfurter",

  "update.checking": "Checking for updates …",
  "update.latest": "The widget is up to date.",
  "update.latestHint": "There is no newer version.",
  "update.available": "Version {version} is available",
  "update.installed": "Version {version} is installed.",
  "update.restartHint": "The widget restarts after the installation. Your settings are kept.",
  "update.notInstallable": "This copy cannot update itself. Download:",
  "update.install": "Install now",
  "update.later": "Later",
  "update.cancel": "Cancel",
  "update.close": "Close",
  "update.downloading": "Downloading …",
  "update.installing": "Installing, the widget restarts in a moment …",
  "update.checkFailed": "The check for updates failed.",
  "update.checkFailedHint": "Please check the internet connection.",
  "update.installFailed": "The update could not be installed.",
  "update.installFailedHint": "The current version stays installed. Manual download:",

  "coin.favoriteAdd": "Mark as favourite",
  "coin.favoriteRemove": "Remove favourite",
  "coin.favoriteAddFor": "Mark {name} as favourite",
  "coin.favoriteRemoveFor": "{name}: remove favourite",
  "coin.notAt": "not on {source}",
  "coin.changeColor": "Change colour",
  "coin.changeColorFor": "Change colour of {name}",
  "coin.color": "Colour",

  "color.blue": "Blue",
  "color.orange": "Orange",
  "color.aqua": "Teal",
  "color.yellow": "Yellow",
  "color.magenta": "Magenta",
  "color.green": "Green",
  "color.violet": "Violet",
  "color.red": "Red",
};

const MESSAGES: Record<Language, Record<MessageKey, string>> = { de, en };

/** German if the system language is German, otherwise English. */
export function detectLanguage(): Language {
  const system = typeof navigator !== "undefined" ? navigator.language : "";
  return system?.toLowerCase().startsWith("de") ? "de" : "en";
}

let current = $state<Language>(detectLanguage());

export function setLanguage(language: Language): void {
  current = language === "en" ? "en" : "de";
  if (typeof document !== "undefined") document.documentElement.lang = current;
}

export function language(): Language {
  return current;
}

/** Locale for numbers and dates: de-DE writes "42.418,52 €" (as Coinbase), en-GB "€42,418.52". */
export function locale(): string {
  return current === "de" ? "de-DE" : "en-GB";
}

/** Translates `key`, replacing `{name}` placeholders with `params`. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let text = MESSAGES[current][key] ?? de[key];
  if (params) {
    for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}
