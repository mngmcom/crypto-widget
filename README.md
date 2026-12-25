# Crypto Widget

A desktop widget that shows price charts of selected cryptocurrencies, in a Coinbase-like look.
Runs on Windows 11 and Linux (Mint 22 Cinnamon, Arch-based systems such as CachyOS with KDE
Plasma) from one code base.

<p align="center">
  <img src="docs/screenshot.png" width="420" alt="The widget showing one-year price charts of Bitcoin and Ethereum in euros, light theme">
</p>

- Borderless card that stays below normal windows and has no taskbar entry; a tray icon opens
  the settings, reloads prices, checks for updates, hides the widget or quits.
- Lock: the widget can no longer be moved or resized, so a stray drag does not shift it; charts,
  buttons, the range bar and loading keep working. Toggled by the lock button in the widget, the
  "Lock widget" entry in the tray menu or the checkbox in the settings. On KDE, Alt + drag still
  moves any window; no application can turn that off.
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
- **Linux:** `Krypto-Widget_<version>_amd64.AppImage`. Make it executable
  (`chmod +x Krypto-Widget_*.AppImage`, or Properties → Permissions) and start it. AppImages need
  FUSE 2 if it is missing: `sudo apt install libfuse2t64` on Mint 22, `sudo pacman -S fuse2` on
  Arch/CachyOS. The AppImage is built on Ubuntu 24.04 and needs Mint 22 or another distribution
  of that age or newer.

  On its first start the widget adds itself to the start menu, in the group "Office" (German:
  "Büro" in Cinnamon, "Büroprogramme" in KDE Plasma). If you move the AppImage, start it once from
  its new place; if you delete it, the menu no longer shows the entry. On KDE Plasma the widget
  restarts the Plasma shell once after creating the entry, as the menu may not show it otherwise;
  the panel disappears for a moment, open programs keep running. Changes made with a menu
  editor are kept. The entry is `~/.local/share/applications/crypto-widget.desktop`.

  Versions before 0.2.0 ran as native Wayland clients on Plasma and could not keep their position.

### Updates

The widget looks for a new release after each start and offers to install it; "Check for
updates …" in the tray menu does the same at any time. Nothing is installed without a click on
"Install now". Windows runs the new installer; on Linux the AppImage is replaced in place and
keeps its file name, even if that contains the old version number. The folder of the AppImage must
be writable.

Versions up to 0.2.3 have no update function and must be updated by hand once: run the new
installer, or quit the widget and start the new AppImage. If "Start automatically at login" is on,
the new AppImage points the login entry to itself; then delete the old file.

## Stack

Tauri 2 (Rust) · Svelte 5 + TypeScript · Vite · uPlot.

```
src/lib/        data layer: sources (coinbase, kraken, coingecko), fx, cache, settings, theme
src/widget/     widget window (stacked rows, overlay chart, range bar)
src/settings/   settings window (source, currency, theme, coin list with favourites)
src/update/     update window (offers, downloads and installs a new version)
src-tauri/      window setup, tray, settings window, Linux theme detection (theme.rs),
                updates (update.rs), Linux start menu entry (menu_entry.rs),
                clean restart of the AppImage (appimage.rs)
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

Keep-below, skip-taskbar and the saved window position rely on X11 window hints, which Wayland
does not offer to applications. In a Wayland session (e.g. KDE Plasma) the widget therefore runs
through XWayland (`GDK_BACKEND=x11`, set at start unless `GDK_BACKEND` is already set).
Transparency needs a compositor (Muffin on Cinnamon, KWin on Plasma).

WebKitGTK loses the paint of the widget card when it turns visible at start: its background,
border and rounded corners stay transparent until the page is repainted as a whole. Once the card
is on screen, the widget calls `widget_ready`, which on Linux resizes the window by one pixel and
back (`repaint_widget` in `src-tauri/src/lib.rs`).

To test a build with the libraries the AppImage ships (WebKitGTK, the tray library), unpack a
released AppImage and swap in the new binary:

```bash
./Krypto-Widget_*.AppImage --appimage-extract      # creates squashfs-root/
npm run tauri build -- --debug --no-bundle         # debug builds never touch the autostart entry
cp src-tauri/target/debug/crypto-widget squashfs-root/usr/bin/crypto-widget
squashfs-root/AppRun                               # quit the installed widget first
```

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

- The release also contains `latest.json`, which the updater reads from
  `releases/latest/download/`. The app downloads it without logging in, so the repository (or at
  least the one in `plugins.updater.endpoints`) must be public.
- Updates are signed. The release workflow needs the private key as repository secret
  `TAURI_SIGNING_PRIVATE_KEY`; the public key is in `src-tauri/tauri.conf.json`. Keep a backup of
  the private key: without it, installed widgets reject every further update.

  ```bash
  gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/crypto-widget.key
  ```

## Known limitations

- Windows "Show desktop" (Win+D) hides the widget too, like every always-on-bottom window.
- WebKitGTK 2.50 (Ubuntu 22.04, Mint 21) smears translucent widget backgrounds; the AppImage
  bundles 2.52 from Ubuntu 24.04, which does not.
- CoinGecko's free plan only returns one year of history, so "Max" shows one year there.
- Coinbase and Kraken only list coins they trade; other coins are greyed out in the settings.

## License

[MIT](LICENSE)
