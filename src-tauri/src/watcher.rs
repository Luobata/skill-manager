use std::{
    collections::BTreeSet,
    path::{Path, PathBuf},
    sync::{mpsc, Mutex},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

use crate::{
    models::{RootChangeEvent, WatcherStatus},
    scanner,
};

const EVENT_NAME: &str = "skillmesh://roots-changed";
const DEBOUNCE_WINDOW: Duration = Duration::from_millis(450);

pub struct WatchState {
    watcher: Mutex<Option<RecommendedWatcher>>,
    paths: Mutex<Vec<String>>,
}

impl Default for WatchState {
    fn default() -> Self {
        Self {
            watcher: Mutex::new(None),
            paths: Mutex::new(Vec::new()),
        }
    }
}

impl WatchState {
    pub fn configure(
        &self,
        paths: Vec<String>,
        app_handle: AppHandle,
    ) -> Result<WatcherStatus, String> {
        if paths.is_empty() {
            *self
                .watcher
                .lock()
                .map_err(|_| "Directory watcher lock is unavailable".to_string())? = None;
            self.set_paths(Vec::new())?;
            return Ok(WatcherStatus {
                active: false,
                paths: Vec::new(),
                warning: None,
            });
        }

        let canonical_paths = scanner::validate_root_paths(paths)?;
        let display_paths = canonical_paths
            .iter()
            .map(|path| path.to_string_lossy().into_owned())
            .collect::<Vec<_>>();
        let (sender, receiver) = mpsc::channel::<Vec<PathBuf>>();
        let mut watcher = notify::recommended_watcher(move |result: notify::Result<Event>| {
            if let Ok(event) = result {
                if matches!(event.kind, EventKind::Access(_)) {
                    return;
                }
                let paths = event
                    .paths
                    .into_iter()
                    .filter(|path| should_emit(path))
                    .collect::<Vec<_>>();
                if !paths.is_empty() {
                    let _ = sender.send(paths);
                }
            }
        })
        .map_err(|error| format!("Unable to create directory watcher: {error}"))?;

        for path in &canonical_paths {
            watcher
                .watch(path, RecursiveMode::Recursive)
                .map_err(|error| format!("Unable to watch {}: {error}", path.display()))?;
        }

        thread::Builder::new()
            .name("skillmesh-watch-debounce".to_string())
            .spawn(move || emit_debounced(receiver, app_handle))
            .map_err(|error| format!("Unable to start watcher event loop: {error}"))?;

        *self
            .watcher
            .lock()
            .map_err(|_| "Directory watcher lock is unavailable".to_string())? = Some(watcher);
        self.set_paths(display_paths.clone())?;

        Ok(WatcherStatus {
            active: true,
            paths: display_paths,
            warning: None,
        })
    }

    fn set_paths(&self, paths: Vec<String>) -> Result<(), String> {
        *self
            .paths
            .lock()
            .map_err(|_| "Watcher path lock is unavailable".to_string())? = paths;
        Ok(())
    }
}

fn emit_debounced(receiver: mpsc::Receiver<Vec<PathBuf>>, app_handle: AppHandle) {
    while let Ok(paths) = receiver.recv() {
        let mut changed = paths
            .into_iter()
            .map(|path| path.to_string_lossy().into_owned())
            .collect::<BTreeSet<_>>();
        let deadline = Instant::now() + DEBOUNCE_WINDOW;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                break;
            }
            match receiver.recv_timeout(remaining) {
                Ok(paths) => changed.extend(
                    paths
                        .into_iter()
                        .map(|path| path.to_string_lossy().into_owned()),
                ),
                Err(mpsc::RecvTimeoutError::Timeout) => break,
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            }
        }
        let payload = RootChangeEvent {
            paths: changed.into_iter().collect(),
            occurred_at: now_millis(),
        };
        let _ = app_handle.emit(EVENT_NAME, payload);
    }
}

fn should_emit(path: &Path) -> bool {
    if path.file_name().is_some_and(|name| name == ".DS_Store") {
        return false;
    }
    !path.components().any(|component| {
        let value = component.as_os_str().to_string_lossy();
        matches!(
            value.as_ref(),
            ".git"
                | "node_modules"
                | "target"
                | "dist"
                | "build"
                | ".next"
                | ".cache"
                | "__pycache__"
                | ".venv"
        )
    })
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::should_emit;

    #[test]
    fn ignores_build_and_git_noise() {
        assert!(!should_emit(Path::new("/tmp/skill/.git/index")));
        assert!(!should_emit(Path::new("/tmp/skill/node_modules/pkg/file")));
        assert!(!should_emit(Path::new("/tmp/skill/.DS_Store")));
        assert!(should_emit(Path::new("/tmp/skill/SKILL.md")));
        assert!(should_emit(Path::new("/tmp/skill/scripts/run.sh")));
    }
}
