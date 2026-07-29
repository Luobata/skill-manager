use crate::{
    catalog::Catalog,
    discovery,
    models::{
        ActivityRecord, CatalogBootstrap, DirectoryRoot, DiscoverySnapshot, ScanReport,
        SourceInput, SourceRecord, WatcherStatus,
    },
    scanner, sources,
    watcher::WatchState,
};
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn load_catalog(catalog: State<'_, Catalog>) -> Result<CatalogBootstrap, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || catalog.bootstrap())
        .await
        .map_err(|error| format!("Catalog bootstrap task failed: {error}"))?
}

#[tauri::command]
pub async fn discover_local_state(
    catalog: State<'_, Catalog>,
) -> Result<DiscoverySnapshot, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let snapshot = discovery::discover()?;
        catalog.save_discovery(&snapshot)?;
        Ok(snapshot)
    })
    .await
    .map_err(|error| format!("Local discovery task failed: {error}"))?
}

#[tauri::command]
pub async fn scan_skill_roots(
    paths: Vec<String>,
    trigger: Option<String>,
    catalog: State<'_, Catalog>,
) -> Result<ScanReport, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let report = scanner::scan(paths)?;
        catalog.publish_scan(&report, trigger.as_deref().unwrap_or("manual"))?;
        Ok(report)
    })
    .await
    .map_err(|error| format!("Skill scan task failed: {error}"))?
}

#[tauri::command]
pub async fn save_directory_preferences(
    roots: Vec<DirectoryRoot>,
    selected_root_ids: Vec<String>,
    catalog: State<'_, Catalog>,
) -> Result<(), String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        catalog.save_directory_preferences(&roots, &selected_root_ids)
    })
    .await
    .map_err(|error| format!("Directory preference task failed: {error}"))?
}

#[tauri::command]
pub fn configure_root_watch(
    paths: Vec<String>,
    app_handle: AppHandle,
    state: State<'_, WatchState>,
) -> Result<WatcherStatus, String> {
    state.configure(paths, app_handle)
}

#[tauri::command]
pub async fn list_sources(catalog: State<'_, Catalog>) -> Result<Vec<SourceRecord>, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || catalog.list_sources())
        .await
        .map_err(|error| format!("Source list task failed: {error}"))?
}

#[tauri::command]
pub async fn upsert_source(
    input: SourceInput,
    catalog: State<'_, Catalog>,
) -> Result<SourceRecord, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let input = sources::validate_input(input)?;
        catalog.upsert_source(&input)
    })
    .await
    .map_err(|error| format!("Source save task failed: {error}"))?
}

#[tauri::command]
pub async fn check_source(id: String, catalog: State<'_, Catalog>) -> Result<SourceRecord, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let source = catalog.get_source(&id)?;
        match sources::check_remote(&source) {
            Ok(revision) => catalog.record_source_check(&id, Some(&revision), None),
            Err(error) => catalog.record_source_check(&id, None, Some(&error)),
        }
    })
    .await
    .map_err(|error| format!("Source check task failed: {error}"))?
}

#[tauri::command]
pub async fn list_activity(
    limit: Option<usize>,
    catalog: State<'_, Catalog>,
) -> Result<Vec<ActivityRecord>, String> {
    let catalog = catalog.inner().clone();
    tauri::async_runtime::spawn_blocking(move || catalog.list_activity(limit.unwrap_or(80)))
        .await
        .map_err(|error| format!("Activity list task failed: {error}"))?
}
