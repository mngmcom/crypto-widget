//! In-app updates from the GitHub releases (tauri-plugin-updater). The release workflow publishes
//! `latest.json` with the version, download URLs and signatures; the updater only installs a
//! package signed with the key that belongs to `plugins.updater.pubkey` in `tauri.conf.json`.
//!
//! A new version is looked for once after the start and from the tray menu. Both lead to the
//! update window (`src/update`), which offers the installation; nothing is installed unasked.

use std::{sync::Mutex, thread, time::Duration};

use serde::Serialize;
use tauri::{
    async_runtime::{self, JoinHandle},
    ipc::Channel,
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_updater::{Update, UpdaterExt};
use tauri_plugin_window_state::AppHandleExt;

use crate::{current_language, i18n::texts, state_flags};

pub const WINDOW: &str = "update";

/// Waiting times before the attempts of the check at start. After a login the network is often
/// not up yet, so a failed check is repeated a few times.
const START_CHECK_DELAYS: [u64; 4] = [5, 30, 120, 600];
const CHECK_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    current_version: String,
    /// False if this copy cannot replace itself, see `can_install`.
    installable: bool,
}

#[derive(Clone, Serialize)]
#[serde(tag = "event", rename_all = "camelCase")]
pub enum InstallEvent {
    Progress { downloaded: u64, total: Option<u64> },
    Installing,
    Failed { message: String },
}

#[derive(Default)]
pub struct UpdateState {
    /// The update found last, the one `install_update` installs.
    update: Mutex<Option<Update>>,
    /// Result of the check at start, handed to the window it opens (saves a second request).
    found_at_start: Mutex<Option<UpdateInfo>>,
    /// The running download; closing the update window cancels it.
    download: Mutex<Option<JoinHandle<()>>>,
}

/// On Linux only an AppImage can be replaced: for any other executable the updater would overwrite
/// the binary itself with an AppImage. Debug builds must not be replaced by a release either.
fn can_install(app: &AppHandle) -> bool {
    if cfg!(debug_assertions) {
        return false;
    }
    #[cfg(target_os = "linux")]
    return app.env().appimage.is_some();
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        true
    }
}

async fn check(app: &AppHandle) -> tauri_plugin_updater::Result<Option<UpdateInfo>> {
    let handle = app.clone();
    let update = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        // Windows only: the updater starts the installer and ends the process without the usual
        // exit events, so the window position is saved here.
        .on_before_exit(move || {
            let _ = handle.save_window_state(state_flags());
            handle.cleanup_before_exit();
        })
        .build()?
        .check()
        .await?;
    let info = update.as_ref().map(|update| UpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        installable: can_install(app),
    });
    *app.state::<UpdateState>().update.lock().unwrap() = update;
    Ok(info)
}

/// Looks for a new version in the background and opens the update window if there is one.
/// Debug builds only check from the tray menu.
pub fn check_at_start(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        for delay in START_CHECK_DELAYS {
            thread::sleep(Duration::from_secs(delay));
            match async_runtime::block_on(check(&app)) {
                Ok(None) => return,
                Ok(info) => {
                    // An open window (tray menu) already shows its own result.
                    if app.get_webview_window(WINDOW).is_none() {
                        *app.state::<UpdateState>().found_at_start.lock().unwrap() = info;
                        open_window(&app);
                    }
                    return;
                }
                Err(error) => eprintln!("could not check for updates: {error}"),
            }
        }
    });
}

/// Opens the update window, which then checks for updates; an open one checks again.
/// Off the calling thread for the same reason as `open_settings_window`.
pub fn open_window(app: &AppHandle) {
    let app = app.clone();
    async_runtime::spawn(async move {
        if let Err(error) = show_window(&app) {
            eprintln!("could not open the update window: {error}");
        }
    });
}

fn show_window(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(WINDOW) {
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return window.emit("update-check-requested", ());
    }
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("update.html".into()))
        .title(texts(current_language(app)).update_title)
        .inner_size(440.0, 230.0)
        .resizable(false)
        .maximizable(false)
        .center()
        .build()?;
    let app = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Destroyed = event {
            cancel_download(&app.state::<UpdateState>());
        }
    });
    Ok(())
}

fn cancel_download(state: &UpdateState) {
    if let Some(download) = state.download.lock().unwrap().take() {
        download.abort();
    }
}

/// The available update, or `None` if this is the latest version.
#[tauri::command]
pub async fn check_for_update(
    app: AppHandle,
    state: State<'_, UpdateState>,
) -> Result<Option<UpdateInfo>, String> {
    let found = state.found_at_start.lock().unwrap().take();
    if found.is_some() {
        return Ok(found);
    }
    check(&app).await.map_err(|error| error.to_string())
}

/// Downloads and installs the update found last, then restarts the app. Reports to `on_event`.
#[tauri::command]
pub fn install_update(
    app: AppHandle,
    state: State<'_, UpdateState>,
    on_event: Channel<InstallEvent>,
) -> Result<(), String> {
    if !can_install(&app) {
        return Err("this copy cannot update itself".into());
    }
    let update = state.update.lock().unwrap().clone();
    let update = update.ok_or("no update available")?;
    cancel_download(&state);
    let task = async_runtime::spawn(async move {
        if let Err(error) = download_and_install(&app, &update, &on_event).await {
            eprintln!("could not install the update: {error}");
            let _ = on_event.send(InstallEvent::Failed {
                message: error.to_string(),
            });
        }
    });
    *state.download.lock().unwrap() = Some(task);
    Ok(())
}

async fn download_and_install(
    app: &AppHandle,
    update: &Update,
    on_event: &Channel<InstallEvent>,
) -> tauri_plugin_updater::Result<()> {
    let mut downloaded = 0;
    let mut reported = 0;
    let bytes = update
        .download(
            |chunk, total| {
                downloaded += chunk as u64;
                // The AppImage arrives in thousands of chunks; about 100 messages are enough.
                let step = total.unwrap_or(0).max(10_000_000) / 100;
                if downloaded - reported >= step || Some(downloaded) == total {
                    reported = downloaded;
                    let _ = on_event.send(InstallEvent::Progress { downloaded, total });
                }
            },
            || {},
        )
        .await?;
    // From here on nothing awaits, so closing the window no longer interrupts the installation.
    let _ = on_event.send(InstallEvent::Installing);
    // Windows: starts the installer and ends this process; the installer starts the new version.
    update.install(bytes)?;
    // Linux: the AppImage was replaced in place (same path, so the autostart entry stays valid).
    #[cfg(target_os = "linux")]
    crate::appimage::request_restart(app);
    #[cfg(not(target_os = "linux"))]
    app.request_restart();
    Ok(())
}
