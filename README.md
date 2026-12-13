# Crypto Widget

A desktop widget that shows price charts of selected cryptocurrencies, in a Coinbase-like look.
Runs on Windows 11 and Linux Mint (Cinnamon, X11) from one code base.

<p align="center">
  <img src="docs/screenshot.png" width="420" alt="The widget showing one-year price charts of Bitcoin and Ethereum in euros, light theme">
</p>

- Borderless card that stays below normal windows and has no taskbar entry; a tray icon opens
  the settings, reloads prices, hides the widget or quits.
- Charts stacked (one per coin) or overlaid (absolute prices on a log axis).
- Ranges 1H, 24H, 1W, 1M, 1J, Max (Max = since 2017).
- Sources: Coinbase (default), Kraken, CoinGecko. The market-cap ranking always comes from CoinGecko.
- Currencies EUR (default), USD, GBP, CHF, SEK, NOK, DKK, PLN, CZK, HUF. If a source does not
  quote a currency, prices are converted with ECB rates (Frankfurter API).
- Light, dark and system theme (on Linux read from the XDG portal / Cinnamon settings).
- Appearance tab: background colour, background opacity and text colour for the light and the
  dark theme, plus the corner radius, with a live preview. Works the same on Windows and Linux.
- German and English user interface (selector at the top of the settings window; the default
  follows the system language).

## Download

Get the latest build from [Releases](https://github.com/mngmcom/crypto-widget/releases/latest):

- **Windows:** `Krypto-Widget_<version>_x64-setup.exe`. The installer is not code-signed, so
  SmartScreen may warn; choose "More info" → "Run anyway".
- **Linux (Mint Cinnamon):** `Krypto-Widget_<version>_amd64.AppImage`. Make it executable
  (`chmod +x Krypto-Widget_*.AppImage`, or Properties → Permissions) and start it. AppImages need
  FUSE 2 (`sudo apt install libfuse2t64` on Mint 22, `libfuse2` on Mint 21) if it is missing.

## Stack

Tauri 2 (Rust) · Svelte 5 + TypeScript · Vite · uPlot.

```
src/lib/        data layer: sources (coinbase, kraken, coingecko), fx, cache, settings, theme
src/widget/     widget window (stacked rows, overlay chart, range bar)
src/settings/   settings window (source, currency, theme, coin list with favourites)
src-tauri/      window setup, tray, settings window, Linux theme detection (theme.rs)
```

## Development (Windows)

Requirements: Node.js LTS, Rust (rustup, MSVC toolchain), Visual Studio Build Tools with
"Desktop development with C++". WebView2 ships with Windows 11.

```powershell
npm install
npm run tauri dev      # run the widget with hot reload
npm test               # unit tests (vitest)
npm run check          # type check (svelte-check)
cd src-tauri; cargo test
npm run tauri build    # NSIS installer in src-tauri/target/release/bundle/nsis
```

## Linux Mint / Cinnamon

Linux packages must be built on Linux (Tauri does not cross-compile). Same repository and branch.

```bash
sudo apt install build-essential curl wget file libwebkit2gtk-4.1-dev libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev libxdo-dev
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
# Node.js LTS, e.g. via https://github.com/nvm-sh/nvm
npm install
npm run tauri build    # AppImage in src-tauri/target/release/bundle/appimage
```

Cinnamon on X11 is the supported session: keep-below, skip-taskbar and transparency rely on X11
window hints and the Muffin compositor. The experimental Cinnamon Wayland session is not supported.

## Builds and releases

- Every push to `main` runs `.github/workflows/build.yml` (checks, tests, Windows installer and
  AppImage). The packages of a run are under **Actions → build → Artifacts**.
- A version tag publishes a release with both packages (`.github/workflows/release.yml`). The
  version lives in `package.json` and `src-tauri/Cargo.toml` (`tauri.conf.json` reads it from
  `package.json`); the tag must match both:

  ```bash
  # after raising the version to 0.2.0 in package.json and src-tauri/Cargo.toml and committing
  git tag v0.2.0
  git push origin v0.2.0
  ```

## Known limitations

- Windows "Show desktop" (Win+D) hides the widget too, like every always-on-bottom window.
- CoinGecko's free plan only returns one year of history, so "Max" shows one year there.
- Coinbase and Kraken only list coins they trade; other coins are greyed out in the settings.

## License

[MIT](LICENSE)
