//! Start menu entry on Linux. An AppImage is a single file that no installer registers, so the
//! widget adds itself to the menu: a desktop file with the category "Office", which Cinnamon
//! shows as "Büro" and KDE Plasma as "Büroprogramme" ("Office" in English).

use std::{env, fs, io, path::Path, thread, time::Duration};

use tauri::{App, Manager};

use crate::appimage::clean_command;

const ICON: &[u8] = include_bytes!("../icons/icon.png");

/// Adds the running AppImage to the start menu, or points an existing entry to it after the file
/// was moved. Other executables (dev builds, distribution packages) are left alone.
pub fn refresh(app: &App) {
    if cfg!(debug_assertions) {
        return;
    }
    let Some(appimage) = app.env().appimage else {
        return;
    };
    let result = app
        .path()
        .data_dir()
        .map_err(io::Error::other)
        .and_then(|data_dir| write_entry(&data_dir, Path::new(&appimage)));
    match result {
        Ok(true) if is_kde(&env::var("XDG_CURRENT_DESKTOP").unwrap_or_default()) => {
            restart_plasma()
        }
        Ok(_) => {}
        Err(error) => eprintln!("could not add the start menu entry: {error}"),
    }
}

fn is_kde(current_desktop: &str) -> bool {
    current_desktop.split(':').any(|name| name == "KDE")
}

/// The running Plasma shell may not show a new entry although KDE's menu cache already has it, so
/// the shell (panel and desktop, not the open programs) is restarted. Happens only when the entry
/// is created, not on later starts or updates.
fn restart_plasma() {
    const SERVICE: &str = "plasma-plasmashell.service";
    // Restarting the service would end the widget too if it runs as a part of it.
    if fs::read_to_string("/proc/self/cgroup").is_ok_and(|cgroup| cgroup.contains(SERVICE)) {
        return;
    }
    thread::spawn(|| {
        // KDE first notices the new file and rebuilds its menu cache.
        thread::sleep(Duration::from_secs(3));
        // try-restart: does nothing if Plasma was not started by systemd.
        let result = clean_command("systemctl")
            .args(["--user", "try-restart", SERVICE])
            .status();
        if !result.as_ref().is_ok_and(|status| status.success()) {
            eprintln!("could not restart the Plasma shell: {result:?}");
        }
    });
}

/// Returns whether a new entry was created. `data_dir` is `$XDG_DATA_HOME`, usually
/// `~/.local/share`.
fn write_entry(data_dir: &Path, appimage: &Path) -> io::Result<bool> {
    let appimage = appimage
        .to_str()
        .ok_or_else(|| io::Error::other("the path of the AppImage is not valid UTF-8"))?;

    let icon = data_dir.join("icons/hicolor/512x512/apps/crypto-widget.png");
    if fs::read(&icon).ok().as_deref() != Some(ICON) {
        fs::create_dir_all(icon.parent().unwrap())?;
        fs::write(&icon, ICON)?;
    }

    let file = data_dir.join("applications/crypto-widget.desktop");
    let existing = fs::read_to_string(&file).ok();
    let content = match &existing {
        // Keeps what the user changed with a menu editor (name, category, hidden).
        Some(existing) => with_path(existing, appimage),
        None => new_entry(appimage, &icon.to_string_lossy()),
    };
    if existing.as_ref() != Some(&content) {
        fs::create_dir_all(file.parent().unwrap())?;
        fs::write(&file, content)?;
    }
    Ok(existing.is_none())
}

fn new_entry(appimage: &str, icon: &str) -> String {
    format!(
        "[Desktop Entry]\n\
         Type=Application\n\
         Name=Crypto Widget\n\
         Name[de]=Krypto-Widget\n\
         Comment=Cryptocurrency prices on the desktop\n\
         Comment[de]=Krypto-Kurse auf dem Desktop\n\
         {}\n\
         {}\n\
         Icon={}\n\
         Terminal=false\n\
         Categories=Office;Finance;\n\
         StartupWMClass=crypto-widget\n",
        try_exec_line(appimage),
        exec_line(appimage),
        escape(icon),
    )
}

/// The entry with its `Exec` and `TryExec` lines pointing to `appimage`. Further groups of the
/// file (actions) stay as they are.
fn with_path(entry: &str, appimage: &str) -> String {
    let mut in_main_group = false;
    let mut result = String::new();
    for line in entry.lines() {
        if line.starts_with('[') {
            in_main_group = line.trim_end() == "[Desktop Entry]";
        }
        let key = line.split('=').next().unwrap_or_default().trim_end();
        match key {
            "Exec" if in_main_group => result.push_str(&exec_line(appimage)),
            "TryExec" if in_main_group => result.push_str(&try_exec_line(appimage)),
            _ => result.push_str(line),
        }
        result.push('\n');
    }
    result
}

/// The menu hides an entry whose `TryExec` file does not exist, so it goes with the AppImage.
fn try_exec_line(appimage: &str) -> String {
    format!("TryExec={}", escape(appimage))
}

/// The path as a quoted argument; `%` would start a field code.
fn exec_line(appimage: &str) -> String {
    let mut quoted = String::new();
    for c in appimage.chars() {
        match c {
            '"' | '`' | '$' | '\\' => quoted.extend(['\\', c]),
            '%' => quoted.push_str("%%"),
            _ => quoted.push(c),
        }
    }
    format!("Exec=\"{}\"", escape(&quoted))
}

/// Escapes a string value of a desktop file.
fn escape(value: &str) -> String {
    value.replace('\\', "\\\\").replace('\n', "\\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_entry_is_an_office_application() {
        let entry = new_entry("/home/a/.local/bin/Krypto-Widget.AppImage", "/i.png");
        assert!(entry.starts_with("[Desktop Entry]\nType=Application\n"));
        assert!(entry.contains("\nCategories=Office;Finance;\n"));
        assert!(entry.contains("\nTryExec=/home/a/.local/bin/Krypto-Widget.AppImage\n"));
        assert!(entry.contains("\nExec=\"/home/a/.local/bin/Krypto-Widget.AppImage\"\n"));
    }

    #[test]
    fn kde_is_recognised() {
        assert!(is_kde("KDE"));
        assert!(is_kde("ubuntu:KDE"));
        assert!(!is_kde("X-Cinnamon"));
        assert!(!is_kde(""));
    }

    #[test]
    fn special_characters_are_escaped() {
        assert_eq!(exec_line("/a b/100%/W"), "Exec=\"/a b/100%%/W\"");
        assert_eq!(exec_line("/a$b"), r#"Exec="/a\\$b""#);
        assert_eq!(exec_line(r"/a\b"), r#"Exec="/a\\\\b""#);
        assert_eq!(try_exec_line(r"/a\b"), r"TryExec=/a\\b");
    }

    #[test]
    fn moving_the_appimage_keeps_changes_of_the_user() {
        let edited = "[Desktop Entry]\nName=Coins\nExec=\"/old\"\nTryExec=/old\nCategories=Game;\n\
                      NoDisplay=true\n\n[Desktop Action x]\nExec=/other\n";
        let moved = "[Desktop Entry]\nName=Coins\nExec=\"/new\"\nTryExec=/new\nCategories=Game;\n\
                     NoDisplay=true\n\n[Desktop Action x]\nExec=/other\n";
        assert_eq!(with_path(edited, "/new"), moved);
        assert_eq!(with_path(moved, "/new"), moved);
    }
}
