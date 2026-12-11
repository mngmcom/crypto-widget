//! Desktop theme detection for Linux (Cinnamon, also GNOME-like desktops).
//!
//! WebKitGTK does not reliably follow Cinnamon's dark mode via `prefers-color-scheme`, so the
//! frontend asks this module. On Windows the webview (WebView2) knows the theme itself and this
//! module answers "unknown".

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SystemTheme {
    Light,
    Dark,
    Unknown,
}

impl SystemTheme {
    pub fn as_str(self) -> &'static str {
        match self {
            SystemTheme::Light => "light",
            SystemTheme::Dark => "dark",
            SystemTheme::Unknown => "unknown",
        }
    }
}

/// Parses the answer of `org.freedesktop.portal.Settings.Read(org.freedesktop.appearance, color-scheme)`
/// as printed by `gdbus`, e.g. `(<<uint32 1>>,)`. 1 = prefer dark, 2 = prefer light, 0 = no preference.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_portal_color_scheme(output: &str) -> Option<SystemTheme> {
    let start = output.find("uint32")? + "uint32".len();
    let digits: String = output[start..]
        .trim_start()
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    match digits.parse::<u32>().ok()? {
        1 => Some(SystemTheme::Dark),
        2 => Some(SystemTheme::Light),
        _ => None,
    }
}

/// Parses a `color-scheme` gsettings value such as `'prefer-dark'`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_color_scheme_setting(value: &str) -> Option<SystemTheme> {
    match value.trim().trim_matches('\'') {
        "prefer-dark" => Some(SystemTheme::Dark),
        "prefer-light" => Some(SystemTheme::Light),
        _ => None,
    }
}

/// Derives the theme from a GTK theme name such as `'Mint-Y-Dark-Aqua'`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn parse_gtk_theme_name(value: &str) -> Option<SystemTheme> {
    let name = value.trim().trim_matches('\'').to_ascii_lowercase();
    if name.is_empty() {
        None
    } else if name.contains("dark") {
        Some(SystemTheme::Dark)
    } else {
        Some(SystemTheme::Light)
    }
}

#[cfg(target_os = "linux")]
pub fn system_theme() -> SystemTheme {
    use std::process::Command;

    fn run(program: &str, args: &[&str]) -> Option<String> {
        let output = Command::new(program).args(args).output().ok()?;
        output
            .status
            .success()
            .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
    }

    fn gsettings(schema: &str, key: &str) -> Option<String> {
        run("gsettings", &["get", schema, key])
    }

    // 1. The XDG desktop portal (Cinnamon provides it via xdg-desktop-portal-xapp).
    if let Some(theme) = run(
        "gdbus",
        &[
            "call",
            "--session",
            "--timeout",
            "1",
            "--dest",
            "org.freedesktop.portal.Desktop",
            "--object-path",
            "/org/freedesktop/portal/desktop",
            "--method",
            "org.freedesktop.portal.Settings.Read",
            "org.freedesktop.appearance",
            "color-scheme",
        ],
    )
    .as_deref()
    .and_then(parse_portal_color_scheme)
    {
        return theme;
    }

    // 2. Explicit color-scheme settings (Cinnamon's portal key, then GNOME's).
    for (schema, key) in [
        ("org.x.apps.portal", "color-scheme"),
        ("org.gnome.desktop.interface", "color-scheme"),
    ] {
        if let Some(theme) = gsettings(schema, key)
            .as_deref()
            .and_then(parse_color_scheme_setting)
        {
            return theme;
        }
    }

    // 3. The name of the GTK theme ("Mint-Y-Dark-Aqua" -> dark).
    for (schema, key) in [
        ("org.cinnamon.desktop.interface", "gtk-theme"),
        ("org.gnome.desktop.interface", "gtk-theme"),
    ] {
        if let Some(theme) = gsettings(schema, key)
            .as_deref()
            .and_then(parse_gtk_theme_name)
        {
            return theme;
        }
    }

    SystemTheme::Unknown
}

#[cfg(not(target_os = "linux"))]
pub fn system_theme() -> SystemTheme {
    SystemTheme::Unknown
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portal_output_old_and_new_format() {
        assert_eq!(
            parse_portal_color_scheme("(<<uint32 1>>,)\n"),
            Some(SystemTheme::Dark)
        );
        assert_eq!(
            parse_portal_color_scheme("(<uint32 2>,)\n"),
            Some(SystemTheme::Light)
        );
        assert_eq!(parse_portal_color_scheme("(<<uint32 0>>,)\n"), None);
        assert_eq!(parse_portal_color_scheme("Error: no such method"), None);
    }

    #[test]
    fn color_scheme_setting() {
        assert_eq!(
            parse_color_scheme_setting("'prefer-dark'\n"),
            Some(SystemTheme::Dark)
        );
        assert_eq!(
            parse_color_scheme_setting("'prefer-light'"),
            Some(SystemTheme::Light)
        );
        assert_eq!(parse_color_scheme_setting("'default'"), None);
    }

    #[test]
    fn gtk_theme_name() {
        assert_eq!(
            parse_gtk_theme_name("'Mint-Y-Dark-Aqua'\n"),
            Some(SystemTheme::Dark)
        );
        assert_eq!(
            parse_gtk_theme_name("'Mint-Y-Aqua'"),
            Some(SystemTheme::Light)
        );
        assert_eq!(parse_gtk_theme_name("''"), None);
    }
}
