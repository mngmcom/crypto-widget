#[cfg(target_os = "linux")]
mod appimage;
mod i18n;
#[cfg(target_os = "linux")]
mod menu_entry;
mod theme;
mod update;

use std::sync::Mutex;

use i18n::{texts, Language};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry,
};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

const WIDGET: &str = "widget";
const SETTINGS: &str = "settings";
const TRAY: &str = "main";

/// The tray menu entries, kept to relabel them when the language changes.
struct TrayItems {
    toggle: MenuItem<Wry>,
    lock: CheckMenuItem<Wry>,
    settings: MenuItem<Wry>,
    reload: MenuItem<Wry>,
    update: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

#[derive(Default)]
struct UiState {
    language: Mutex<Language>,
    tray_items: Mutex<Option<TrayItems>>,
}

fn current_language(app: &AppHandle) -> Language {
    app.try_state::<UiState>()
        .and_then(|state| state.language.lock().ok().map(|language| *language))
        .unwrap_or_default()
}

/// Only position and size are restored: the widget's window style always comes from the config.
fn state_flags() -> StateFlags {
    StateFlags::POSITION | StateFlags::SIZE
}

/// Opens the settings window off the calling thread. On Windows, creating a webview window inside
/// a synchronous command or an event handler deadlocks WebView2 (the window stays white and the
/// whole app hangs), so every caller goes through the async runtime.
fn open_settings_window(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = show_settings(&app) {
            eprintln!("could not open the settings window: {error}");
        }
    });
}

/// Opens the settings window, or brings it to the front if it is already open.
fn show_settings(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(SETTINGS) {
        window.unminimize()?;
        window.show()?;
        window.set_focus()?;
        return Ok(());
    }
    WebviewWindowBuilder::new(app, SETTINGS, WebviewUrl::App("settings.html".into()))
        .title(texts(current_language(app)).settings_title)
        .inner_size(600.0, 780.0)
        .min_inner_size(420.0, 480.0)
        .center()
        .build()?;
    Ok(())
}

/// Moves the widget to the bottom of the z-order. tao only enforces "always on bottom" when the
/// z-order changes anyway, so a freshly shown widget would otherwise start above other windows.
fn push_to_bottom(window: &WebviewWindow) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        };
        if let Ok(hwnd) = window.hwnd() {
            // SAFETY: the handle belongs to a live window of this process.
            unsafe {
                let _ = SetWindowPos(
                    HWND(hwnd.0),
                    Some(HWND_BOTTOM),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            }
        }
    }
    #[cfg(not(windows))]
    {
        // GTK applies the keep-below hint on map; setting it again is harmless.
        let _ = window.set_always_on_bottom(true);
    }
}

fn show_widget(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WIDGET) {
        let _ = window.show();
        push_to_bottom(&window);
    }
}

fn toggle_widget(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WIDGET) {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            let _ = window.show();
            push_to_bottom(&window);
        }
    }
}

/// WebKitGTK (transparent window, X11/XWayland) loses the paint of the widget card when it turns
/// from hidden to visible at start: its background, border and rounded corners stay transparent
/// until something repaints the whole page. Resizing by one pixel and back does that, just as a
/// manual resize does. Runs off the main thread: the two sizes must reach the window manager as
/// separate configure events, or GTK merges them and nothing is repainted.
#[cfg(target_os = "linux")]
fn repaint_widget(window: WebviewWindow) {
    use std::{thread, time::Duration};
    use tauri::PhysicalSize;

    thread::spawn(move || {
        thread::sleep(Duration::from_millis(200));
        let Ok(size) = window.inner_size() else {
            return;
        };
        // A locked widget is not resizable, and GTK ignores size changes then: allow them briefly.
        let locked = !window.is_resizable().unwrap_or(true);
        if locked {
            let _ = window.set_resizable(true);
        }
        let _ = window.set_size(PhysicalSize::new(size.width + 1, size.height));
        thread::sleep(Duration::from_millis(150));
        let _ = window.set_size(size);
        if locked {
            thread::sleep(Duration::from_millis(150));
            let _ = window.set_resizable(false);
        }
    });
}

/// Called by the widget once its card is on screen (after the window state was restored).
#[tauri::command]
fn widget_ready(window: WebviewWindow) {
    push_to_bottom(&window);
    #[cfg(target_os = "linux")]
    repaint_widget(window);
}

/// Locks or unlocks the widget (the `locked` setting, owned by the widget's frontend). A locked
/// widget cannot be resized, not even at its edges, and the tray entry shows a check mark. Moving
/// is the frontend's part: its header stops being a drag region.
#[tauri::command]
fn set_locked(app: AppHandle, state: State<'_, UiState>, locked: bool) {
    if let Some(window) = app.get_webview_window(WIDGET) {
        let _ = window.set_resizable(!locked);
    }
    if let Ok(items) = state.tray_items.lock() {
        if let Some(items) = items.as_ref() {
            let _ = items.lock.set_checked(locked);
        }
    }
}

/// Async on purpose: async commands run on a worker thread, see `open_settings_window`.
#[tauri::command]
async fn open_settings(app: AppHandle) -> Result<(), String> {
    show_settings(&app).map_err(|error| error.to_string())
}

/// Relabels the tray menu, tooltip and window titles ("de" or "en").
#[tauri::command]
fn set_language(app: AppHandle, state: State<'_, UiState>, language: String) {
    let language = Language::from_code(&language);
    if let Ok(mut current) = state.language.lock() {
        *current = language;
    }
    let texts = texts(language);
    if let Ok(items) = state.tray_items.lock() {
        if let Some(items) = items.as_ref() {
            let _ = items.toggle.set_text(texts.toggle_widget);
            let _ = items.lock.set_text(texts.lock_widget);
            let _ = items.settings.set_text(texts.settings);
            let _ = items.reload.set_text(texts.reload);
            let _ = items.update.set_text(texts.check_update);
            let _ = items.quit.set_text(texts.quit);
        }
    }
    if let Some(tray) = app.tray_by_id(TRAY) {
        let _ = tray.set_tooltip(Some(texts.tooltip));
    }
    if let Some(window) = app.get_webview_window(WIDGET) {
        let _ = window.set_title(texts.widget_title);
    }
    if let Some(window) = app.get_webview_window(SETTINGS) {
        let _ = window.set_title(texts.settings_title);
    }
    if let Some(window) = app.get_webview_window(update::WINDOW) {
        let _ = window.set_title(texts.update_title);
    }
}

/// "dark", "light" or "unknown" (the frontend then falls back to prefers-color-scheme).
#[tauri::command]
fn system_theme() -> String {
    theme::system_theme().as_str().to_string()
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let texts = texts(Language::default());
    let toggle = MenuItem::with_id(app, "toggle", texts.toggle_widget, true, None::<&str>)?;
    // Checked state comes from the widget's `locked` setting via `set_locked`.
    let lock = CheckMenuItem::with_id(app, "lock", texts.lock_widget, true, false, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", texts.settings, true, None::<&str>)?;
    let reload = MenuItem::with_id(app, "reload", texts.reload, true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", texts.check_update, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", texts.quit, true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &toggle, &lock, &settings, &reload, &update, &separator, &quit,
        ],
    )?;

    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip(texts.tooltip)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "toggle" => toggle_widget(app),
            // The widget flips its `locked` setting, which calls `set_locked` back.
            "lock" => {
                let _ = app.emit("lock-toggle-requested", ());
            }
            "settings" => open_settings_window(app),
            "reload" => {
                let _ = app.emit("reload-requested", ());
            }
            "update" => update::open_window(app),
            "quit" => {
                let _ = app.save_window_state(state_flags());
                app.exit(0);
            }
            _ => {}
        })
        // Left click toggles the widget (Windows; Linux app indicators always open the menu).
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_widget(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    if let Ok(mut items) = app.state::<UiState>().tray_items.lock() {
        *items = Some(TrayItems {
            toggle,
            lock,
            settings,
            reload,
            update,
            quit,
        });
    }
    Ok(())
}

/// The autostart entry stores the path of the executable that enabled it, and "enabled" only
/// means that an entry exists. An installed build re-registers itself on every start, so an
/// entry left by another copy (a dev build, an older install location) points here again.
/// Debug builds never write it: they load their UI from the dev server, which is not running
/// at login.
fn refresh_autostart(app: &tauri::App) {
    if cfg!(debug_assertions) {
        return;
    }
    use tauri_plugin_autostart::ManagerExt;
    let autolaunch = app.autolaunch();
    if autolaunch.is_enabled().unwrap_or(false) {
        if let Err(error) = autolaunch.enable() {
            eprintln!("could not refresh the autostart entry: {error}");
        }
    }
}

/// The app context. On Linux the widget window is created hidden and shown in `setup`: tao shows a
/// visible window first and removes its decorations afterwards. Muffin (Cinnamon) then keeps
/// reporting the height of the title bar it had drawn (`_NET_FRAME_EXTENTS`), so the saved position
/// was 32 pixels too high and the widget moved up to the screen edge with the next start.
fn context() -> tauri::Context<Wry> {
    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    #[cfg(target_os = "linux")]
    for window in &mut context.config_mut().app.windows {
        window.visible = false;
    }
    context
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    appimage::leave_old_mounts();

    tauri::Builder::default()
        // Must be registered first. Starting the app again (e.g. from the start menu) while it
        // runs shows the widget and opens the settings: there is no taskbar button to click.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_widget(app);
            open_settings_window(app);
        }))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(state_flags())
                // Fixed size, always centred.
                .with_denylist(&[update::WINDOW])
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(UiState::default())
        .manage(update::UpdateState::default())
        .invoke_handler(tauri::generate_handler![
            open_settings,
            set_language,
            set_locked,
            system_theme,
            widget_ready,
            update::check_for_update,
            update::install_update
        ])
        .setup(|app| {
            refresh_autostart(app);
            #[cfg(target_os = "linux")]
            menu_entry::refresh(app);
            build_tray(app)?;
            if let Some(window) = app.get_webview_window(WIDGET) {
                // Created hidden, see `context`; position and size are restored by now.
                #[cfg(target_os = "linux")]
                window.show()?;
                push_to_bottom(&window);
            }
            update::check_at_start(app.handle());
            Ok(())
        })
        .build(context())
        .expect("error while running the crypto widget")
        .run(|_app, _event| {
            #[cfg(target_os = "linux")]
            appimage::on_run_event(_app, &_event);
        });
}
