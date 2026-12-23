//! Texts the Rust side shows itself: tray menu, tray tooltip and window titles.
//! The frontend tells the current language via the `set_language` command.

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Language {
    #[default]
    German,
    English,
}

impl Language {
    pub fn from_code(code: &str) -> Self {
        if code.eq_ignore_ascii_case("en") {
            Language::English
        } else {
            Language::German
        }
    }
}

pub struct Texts {
    pub toggle_widget: &'static str,
    pub lock_widget: &'static str,
    pub settings: &'static str,
    pub reload: &'static str,
    pub check_update: &'static str,
    pub quit: &'static str,
    pub tooltip: &'static str,
    pub widget_title: &'static str,
    pub settings_title: &'static str,
    pub update_title: &'static str,
}

pub fn texts(language: Language) -> Texts {
    match language {
        Language::German => Texts {
            toggle_widget: "Widget ein-/ausblenden",
            lock_widget: "Widget sperren",
            settings: "Einstellungen …",
            reload: "Kurse neu laden",
            check_update: "Nach Updates suchen …",
            quit: "Beenden",
            tooltip: "Krypto-Widget",
            widget_title: "Krypto-Widget",
            settings_title: "Krypto-Widget – Einstellungen",
            update_title: "Krypto-Widget – Update",
        },
        Language::English => Texts {
            toggle_widget: "Show/hide widget",
            lock_widget: "Lock widget",
            settings: "Settings …",
            reload: "Reload prices",
            check_update: "Check for updates …",
            quit: "Quit",
            tooltip: "Crypto Widget",
            widget_title: "Crypto Widget",
            settings_title: "Crypto Widget – Settings",
            update_title: "Crypto Widget – Update",
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn language_codes() {
        assert_eq!(Language::from_code("en"), Language::English);
        assert_eq!(Language::from_code("EN"), Language::English);
        assert_eq!(Language::from_code("de"), Language::German);
        assert_eq!(Language::from_code("fr"), Language::German);
    }
}
