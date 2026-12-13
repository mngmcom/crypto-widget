// Prevents an additional console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Wayland lets no client keep its window below others, hide it from the taskbar or place it
    // at a saved position. Through XWayland (KDE Plasma, GNOME) the X11 window hints work, so the
    // widget uses the X11 backend unless the user chose a backend with GDK_BACKEND.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WAYLAND_DISPLAY").is_some() && std::env::var_os("GDK_BACKEND").is_none() {
        // Single-threaded here: nothing else reads the environment yet.
        std::env::set_var("GDK_BACKEND", "x11");
    }
    crypto_widget_lib::run()
}
