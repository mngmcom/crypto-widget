//! Starting programs from inside an AppImage without passing on its environment.
//!
//! The start scripts of an AppImage prepend directories of its mount (`/tmp/.mount_…`) to many
//! variables, and its runtime keeps the mount until every process that inherited a certain pipe
//! has ended. A plain restart after an update passes both on: the old AppImage stayed mounted
//! (and on disk) and the new version even loaded libraries from it.

use std::{
    env,
    ffi::OsString,
    io,
    os::unix::process::CommandExt,
    path::Path,
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
};

use tauri::{AppHandle, Manager, RunEvent};

const MOUNT: &str = "/.mount_";
/// Set for the clean start of `leave_old_mounts`, so it can never repeat itself.
const CLEAN_START: &str = "CRYPTO_WIDGET_CLEAN_START";
/// Variables that describe the running AppImage.
const APPIMAGE_VARS: [&str; 5] = ["APPIMAGE", "APPDIR", "ARGV0", "OWD", CLEAN_START];

static RESTART: AtomicBool = AtomicBool::new(false);

/// `value` without the entries (separated by `:`) that lie in an AppImage mount and without
/// repeated ones, or `None` if nothing is left. Values without such entries are not changed.
fn without_mounts(value: &str) -> Option<String> {
    if !value.contains(MOUNT) {
        return Some(value.to_owned());
    }
    let mut kept: Vec<&str> = Vec::new();
    for entry in value.split(':') {
        if !entry.is_empty() && !entry.contains(MOUNT) && !kept.contains(&entry) {
            kept.push(entry);
        }
    }
    (!kept.is_empty()).then(|| kept.join(":"))
}

/// Whether `value` has an entry in the mount of another AppImage than the one at `appdir`.
fn has_foreign_mount(value: &str, appdir: &str) -> bool {
    value
        .split(':')
        .any(|entry| entry.contains(MOUNT) && !Path::new(entry).starts_with(appdir))
}

/// A command that gets neither the environment nor open files of this AppImage.
pub fn clean_command(program: impl Into<OsString>) -> Command {
    let mut command = Command::new(program.into());
    for (name, value) in env::vars_os() {
        // Values that are not UTF-8 cannot come from the AppImage's scripts.
        let Some(value) = value.to_str() else {
            continue;
        };
        match without_mounts(value) {
            Some(clean) if clean == value => {}
            Some(clean) => drop(command.env(name, clean)),
            None => drop(command.env_remove(name)),
        }
    }
    for name in APPIMAGE_VARS {
        command.env_remove(name);
    }
    // The working directory lies in the mount as well.
    let home = env::var_os("HOME").filter(|home| Path::new(home).is_dir());
    command.current_dir(home.unwrap_or_else(|| "/".into()));
    // SAFETY: only makes one system call. It marks all files but stdin, stdout and stderr to be
    // closed when the program starts; if the kernel does not know it (before 5.11), they stay open.
    unsafe {
        command.pre_exec(|| {
            libc::syscall(
                libc::SYS_close_range,
                3 as libc::c_uint,
                libc::c_uint::MAX,
                libc::CLOSE_RANGE_CLOEXEC,
            );
            Ok(())
        });
    }
    command
}

/// Starts this AppImage again in place of this process if it was started by an old version that
/// passed on its environment (up to 0.4.0, after an update). Call it before anything else.
pub fn leave_old_mounts() {
    let (Some(appimage), Ok(appdir)) = (env::var_os("APPIMAGE"), env::var("APPDIR")) else {
        return;
    };
    let foreign = env::vars_os().any(|(_, value)| {
        value
            .to_str()
            .is_some_and(|value| has_foreign_mount(value, &appdir))
    });
    if !foreign || env::var_os(CLEAN_START).is_some() {
        return;
    }
    let error = clean_command(appimage)
        .args(env::args_os().skip(1))
        .env(CLEAN_START, "1")
        .exec();
    // Only reached if it failed; the widget then runs as it is.
    eprintln!("could not restart with a clean environment: {error}");
}

/// Ends the app the regular way (saves the window position) and starts the AppImage again.
pub fn request_restart(app: &AppHandle) {
    RESTART.store(true, Ordering::Relaxed);
    app.exit(0);
}

/// Completes `request_restart` once the event loop has ended.
pub fn on_run_event(app: &AppHandle, event: &RunEvent) {
    if !matches!(event, RunEvent::Exit) || !RESTART.load(Ordering::Relaxed) {
        return;
    }
    // Releases the single-instance lock, or the new process would hand over to this one.
    app.cleanup_before_exit();
    let result = app
        .env()
        .appimage
        .ok_or_else(|| io::Error::other("not an AppImage"))
        .and_then(|appimage| clean_command(appimage).spawn());
    if let Err(error) = result {
        eprintln!("could not restart: {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mount_entries_are_removed() {
        assert_eq!(
            without_mounts(
                "/tmp/.mount_KrA/usr/share/:/usr/share:/tmp/.mount_KrB/usr/share:/usr/share:/x:"
            ),
            Some("/usr/share:/x".into())
        );
        assert_eq!(without_mounts("/tmp/.mount_KrA/usr"), None);
        assert_eq!(without_mounts("/a::/a"), Some("/a::/a".into()));
        assert_eq!(without_mounts(""), Some(String::new()));
    }

    #[test]
    fn only_other_mounts_are_foreign() {
        let own = "/tmp/.mount_KrA";
        assert!(!has_foreign_mount("/tmp/.mount_KrA/usr/lib:/usr/lib", own));
        assert!(!has_foreign_mount("/tmp/.mount_KrA//usr", own));
        assert!(!has_foreign_mount("/home/a", own));
        assert!(has_foreign_mount(
            "/tmp/.mount_KrA/usr:/tmp/.mount_KrAB/usr",
            own
        ));
    }

    #[test]
    fn clean_command_closes_inherited_files() {
        use std::os::fd::AsRawFd;
        let file = std::fs::File::open("/dev/null").unwrap();
        // SAFETY: clears close-on-exec of a file owned by this test, like the AppImage's pipe.
        unsafe { libc::fcntl(file.as_raw_fd(), libc::F_SETFD, 0) };
        let test = format!("test -e /proc/self/fd/{}", file.as_raw_fd());
        let status = |mut command: Command| command.args(["-c", &test]).status().unwrap();
        assert!(status(Command::new("sh")).success());
        assert!(!status(clean_command("sh")).success());
    }
}
