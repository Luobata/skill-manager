mod catalog;
mod commands;
mod discovery;
mod models;
mod scanner;
mod sources;
mod watcher;

use std::io;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let database_path = app
                .path()
                .app_data_dir()
                .map_err(io::Error::other)?
                .join("catalog.db");
            let catalog = catalog::Catalog::open(database_path).map_err(io::Error::other)?;
            app.manage(catalog);
            app.manage(watcher::WatchState::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::load_catalog,
            commands::discover_local_state,
            commands::scan_skill_roots,
            commands::save_directory_preferences,
            commands::configure_root_watch,
            commands::list_sources,
            commands::upsert_source,
            commands::check_source,
            commands::list_activity
        ])
        .run(tauri::generate_context!())
        .expect("error while running SkillMesh");
}
