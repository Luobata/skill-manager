use std::{collections::HashSet, fs, path::PathBuf, time::Duration};

use rusqlite::{params, Connection, OptionalExtension, Row, TransactionBehavior};

use crate::{
    discovery::path_id,
    models::{
        ActivityRecord, CatalogBootstrap, DirectoryRoot, DiscoverySnapshot, ScanReport,
        SourceInput, SourceRecord,
    },
};

const SCHEMA_VERSION: u32 = 1;
const MIGRATION_0001: &str = include_str!("../migrations/0001_catalog.sql");

#[derive(Clone)]
pub struct Catalog {
    database_path: PathBuf,
}

impl Catalog {
    pub fn open(database_path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = database_path.parent() {
            fs::create_dir_all(parent).map_err(|error| {
                format!(
                    "Unable to create catalog directory {}: {error}",
                    parent.display()
                )
            })?;
        }

        let catalog = Self { database_path };
        let connection = catalog.connection()?;
        connection
            .execute_batch(MIGRATION_0001)
            .map_err(|error| format!("Unable to migrate the local catalog: {error}"))?;
        connection
            .execute(
                "INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (?1, ?2)",
                params![SCHEMA_VERSION, now_i64()],
            )
            .map_err(|error| format!("Unable to record the catalog schema: {error}"))?;
        Ok(catalog)
    }

    pub fn bootstrap(&self) -> Result<CatalogBootstrap, String> {
        let connection = self.connection()?;
        let directory_preferences_configured = connection
            .query_row("SELECT EXISTS(SELECT 1 FROM directory_roots)", [], |row| {
                row.get::<_, bool>(0)
            })
            .map_err(|error| format!("Unable to inspect directory preferences: {error}"))?;
        let report = connection
            .query_row(
                "SELECT payload_json FROM catalog_state WHERE key = 'scan_report'",
                [],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|error| format!("Unable to load the cached scan: {error}"))?
            .map(|payload| {
                serde_json::from_str::<ScanReport>(&payload)
                    .map_err(|error| format!("Cached scan data is invalid: {error}"))
            })
            .transpose()?;

        let mut custom_roots = Vec::new();
        let mut selected_root_paths = Vec::new();
        {
            let mut statement = connection
                .prepare(
                    "SELECT payload_json, selected, path FROM directory_roots ORDER BY updated_at, path",
                )
                .map_err(|error| format!("Unable to prepare directory preferences: {error}"))?;
            let rows = statement
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, bool>(1)?,
                        row.get::<_, String>(2)?,
                    ))
                })
                .map_err(|error| format!("Unable to read directory preferences: {error}"))?;
            for row in rows {
                let (payload, selected, path) =
                    row.map_err(|error| format!("Unable to decode directory preference: {error}"))?;
                if selected {
                    selected_root_paths.push(path);
                }
                let root = serde_json::from_str::<DirectoryRoot>(&payload)
                    .map_err(|error| format!("Stored directory data is invalid: {error}"))?;
                if root.kind == "custom" {
                    custom_roots.push(root);
                }
            }
        }

        Ok(CatalogBootstrap {
            report,
            custom_roots,
            selected_root_paths,
            directory_preferences_configured,
            sources: list_sources_with_connection(&connection)?,
            activity: list_activity_with_connection(&connection, 80)?,
            database_path: self.database_path.to_string_lossy().into_owned(),
            schema_version: SCHEMA_VERSION,
        })
    }

    pub fn save_discovery(&self, snapshot: &DiscoverySnapshot) -> Result<(), String> {
        let mut connection = self.connection()?;
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("Unable to start discovery transaction: {error}"))?;
        for agent in &snapshot.agents {
            let payload = serde_json::to_string(agent)
                .map_err(|error| format!("Unable to serialize Agent {}: {error}", agent.id))?;
            transaction
                .execute(
                    "INSERT INTO agents(id, name, available, payload_json, last_seen_at)
                     VALUES (?1, ?2, ?3, ?4, ?5)
                     ON CONFLICT(id) DO UPDATE SET
                       name = excluded.name,
                       available = excluded.available,
                       payload_json = excluded.payload_json,
                       last_seen_at = excluded.last_seen_at",
                    params![
                        agent.id,
                        agent.name,
                        agent.available,
                        payload,
                        millis_to_i64(snapshot.detected_at)
                    ],
                )
                .map_err(|error| format!("Unable to persist Agent {}: {error}", agent.id))?;
        }

        let snapshot_payload = serde_json::to_string(snapshot)
            .map_err(|error| format!("Unable to serialize discovery snapshot: {error}"))?;
        upsert_state(
            &transaction,
            "discovery_snapshot",
            &snapshot_payload,
            millis_to_i64(snapshot.detected_at),
        )?;
        transaction
            .commit()
            .map_err(|error| format!("Unable to publish discovery snapshot: {error}"))
    }

    pub fn save_directory_preferences(
        &self,
        roots: &[DirectoryRoot],
        selected_root_ids: &[String],
    ) -> Result<(), String> {
        let selected = selected_root_ids.iter().collect::<HashSet<_>>();
        let mut connection = self.connection()?;
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("Unable to start directory transaction: {error}"))?;
        let updated_at = now_i64();

        for root in roots {
            let payload = serde_json::to_string(root)
                .map_err(|error| format!("Unable to serialize directory {}: {error}", root.path))?;
            transaction
                .execute(
                    "INSERT INTO directory_roots(id, path, kind, payload_json, selected, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                     ON CONFLICT(path) DO UPDATE SET
                       kind = excluded.kind,
                       payload_json = excluded.payload_json,
                       selected = excluded.selected,
                       updated_at = excluded.updated_at",
                    params![
                        root.id,
                        root.path,
                        root.kind,
                        payload,
                        selected.contains(&root.id),
                        updated_at
                    ],
                )
                .map_err(|error| {
                    format!("Unable to persist directory preference {}: {error}", root.path)
                })?;
        }

        let selected_paths = roots
            .iter()
            .filter(|root| selected.contains(&root.id))
            .map(|root| root.path.as_str())
            .collect::<Vec<_>>();
        let context = serde_json::to_string(&selected_paths)
            .map_err(|error| format!("Unable to serialize selected directory paths: {error}"))?;
        insert_activity(
            &transaction,
            &path_id("activity", &format!("directory-preferences:{updated_at}")),
            "directory-preferences",
            "success",
            "目录授权已保存",
            &format!("{} / {} roots selected", selected_paths.len(), roots.len()),
            updated_at,
            Some(&context),
        )?;

        transaction
            .commit()
            .map_err(|error| format!("Unable to save directory preferences: {error}"))
    }

    pub fn publish_scan(&self, report: &ScanReport, trigger: &str) -> Result<(), String> {
        let mut connection = self.connection()?;
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("Unable to start catalog transaction: {error}"))?;
        let updated_at = millis_to_i64(report.scanned_at);

        transaction
            .execute_batch(
                "DELETE FROM skill_agents;
                 DELETE FROM locations;
                 DELETE FROM revisions;
                 DELETE FROM skills;",
            )
            .map_err(|error| format!("Unable to replace the previous catalog view: {error}"))?;

        for skill in &report.skills {
            transaction
                .execute(
                    "INSERT INTO skills(
                       id, name, namespace, description, source_type, health, enabled, tags_json, updated_at
                     ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![
                        skill.id,
                        skill.name,
                        skill.namespace,
                        skill.description,
                        skill.source_type,
                        skill.health,
                        skill.enabled,
                        serde_json::to_string(&skill.tags).map_err(|error| format!(
                            "Unable to serialize tags for {}: {error}",
                            skill.name
                        ))?,
                        updated_at
                    ],
                )
                .map_err(|error| format!("Unable to persist Skill {}: {error}", skill.name))?;

            for variant in &skill.variants {
                transaction
                    .execute(
                        "INSERT INTO revisions(skill_id, tree_hash, short_revision, location_count)
                         VALUES (?1, ?2, ?3, ?4)",
                        params![
                            skill.id,
                            variant.tree_hash,
                            variant.revision,
                            usize_to_i64(variant.locations)
                        ],
                    )
                    .map_err(|error| {
                        format!("Unable to persist revision {}: {error}", variant.revision)
                    })?;
            }

            for location in &skill.locations {
                transaction
                    .execute(
                        "INSERT INTO locations(
                           id, skill_id, root_id, root_name, path, display_path, tree_hash,
                           short_revision, is_symlink, read_only, agent_ids_json
                         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                        params![
                            location.id,
                            skill.id,
                            location.root_id,
                            location.root_name,
                            location.path,
                            location.display_path,
                            location.tree_hash,
                            location.revision,
                            location.is_symlink,
                            location.read_only,
                            serde_json::to_string(&location.agent_ids).map_err(|error| format!(
                                "Unable to serialize location agents: {error}"
                            ))?
                        ],
                    )
                    .map_err(|error| {
                        format!("Unable to persist location {}: {error}", location.path)
                    })?;
            }

            for agent_id in &skill.agent_ids {
                transaction
                    .execute(
                        "INSERT INTO skill_agents(skill_id, agent_id) VALUES (?1, ?2)",
                        params![skill.id, agent_id],
                    )
                    .map_err(|error| {
                        format!(
                            "Unable to persist Agent mapping for {}: {error}",
                            skill.name
                        )
                    })?;
            }
        }

        let report_payload = serde_json::to_string(report)
            .map_err(|error| format!("Unable to serialize scan report: {error}"))?;
        upsert_state(&transaction, "scan_report", &report_payload, updated_at)?;

        let status = if report.issues.is_empty() {
            "success"
        } else {
            "warning"
        };
        transaction
            .execute(
                "INSERT INTO scan_runs(
                   trigger, status, roots_scanned, manifests_found, logical_skills,
                   issue_count, elapsed_ms, created_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    trigger,
                    status,
                    usize_to_i64(report.roots_scanned),
                    usize_to_i64(report.manifests_found),
                    usize_to_i64(report.skills.len()),
                    usize_to_i64(report.issues.len()),
                    millis_to_i64(report.elapsed_ms),
                    updated_at
                ],
            )
            .map_err(|error| format!("Unable to record scan run: {error}"))?;
        let run_id = transaction.last_insert_rowid();
        let conflict_count = report
            .skills
            .iter()
            .filter(|skill| skill.health == "conflict")
            .count();
        let title = match trigger {
            "watcher" => "目录变化已重新校验",
            "startup" => "启动 reconciliation 完成",
            _ => "手动扫描完成",
        };
        let detail = format!(
            "{} roots · {} manifests · {} logical Skills · {} conflicts · {} ms",
            report.roots_scanned,
            report.manifests_found,
            report.skills.len(),
            conflict_count,
            report.elapsed_ms
        );
        let context = serde_json::json!({
            "trigger": trigger,
            "issues": report.issues.len(),
            "conflicts": conflict_count,
        })
        .to_string();
        insert_activity(
            &transaction,
            &format!("activity-scan-{run_id}"),
            "scan",
            status,
            title,
            &detail,
            updated_at,
            Some(&context),
        )?;

        transaction
            .execute(
                "DELETE FROM scan_runs WHERE id NOT IN (
                   SELECT id FROM scan_runs ORDER BY created_at DESC, id DESC LIMIT 200
                 )",
                [],
            )
            .map_err(|error| format!("Unable to prune scan history: {error}"))?;
        transaction
            .execute(
                "DELETE FROM activity_events WHERE id NOT IN (
                   SELECT id FROM activity_events ORDER BY created_at DESC LIMIT 500
                 )",
                [],
            )
            .map_err(|error| format!("Unable to prune activity history: {error}"))?;

        transaction
            .commit()
            .map_err(|error| format!("Unable to publish catalog snapshot: {error}"))
    }

    pub fn list_sources(&self) -> Result<Vec<SourceRecord>, String> {
        list_sources_with_connection(&self.connection()?)
    }

    pub fn upsert_source(&self, input: &SourceInput) -> Result<SourceRecord, String> {
        let mut connection = self.connection()?;
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("Unable to start source transaction: {error}"))?;
        let now = now_i64();
        let existing = transaction
            .query_row(
                "SELECT id, created_at FROM sources WHERE url = ?1 AND requested_ref = ?2",
                params![input.url, input.requested_ref],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)),
            )
            .optional()
            .map_err(|error| format!("Unable to check existing Source: {error}"))?;
        let (id, created_at) = if let Some((id, created_at)) = existing {
            (id, created_at)
        } else {
            let id = input.id.clone().unwrap_or_else(|| {
                path_id("source", &format!("{}:{}", input.url, input.requested_ref))
            });
            (id, now)
        };

        transaction
            .execute(
                "INSERT INTO sources(
                   id, name, url, requested_ref, resolved_revision, status, trust,
                   last_checked_at, error, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, NULL, 'unchecked', 'untrusted', NULL, NULL, ?5, ?6)
                 ON CONFLICT(id) DO UPDATE SET
                   name = excluded.name,
                   url = excluded.url,
                   requested_ref = excluded.requested_ref,
                   resolved_revision = NULL,
                   status = 'unchecked',
                   last_checked_at = NULL,
                   error = NULL,
                   updated_at = excluded.updated_at",
                params![
                    id,
                    input.name,
                    input.url,
                    input.requested_ref,
                    created_at,
                    now
                ],
            )
            .map_err(|error| format!("Unable to save Source: {error}"))?;

        let activity_id = path_id("activity", &format!("source:{id}:{now}"));
        insert_activity(
            &transaction,
            &activity_id,
            "source",
            "neutral",
            "Git Source 已保存",
            &format!("{} · {}", input.name, input.requested_ref),
            now,
            Some(&id),
        )?;
        transaction
            .commit()
            .map_err(|error| format!("Unable to commit Source: {error}"))?;
        self.get_source(&id)
    }

    pub fn get_source(&self, id: &str) -> Result<SourceRecord, String> {
        self.connection()?
            .query_row(
                "SELECT id, name, url, requested_ref, resolved_revision, status, trust,
                        last_checked_at, error, created_at, updated_at
                 FROM sources WHERE id = ?1",
                params![id],
                map_source,
            )
            .optional()
            .map_err(|error| format!("Unable to read Source: {error}"))?
            .ok_or_else(|| format!("Source not found: {id}"))
    }

    pub fn record_source_check(
        &self,
        id: &str,
        revision: Option<&str>,
        error_message: Option<&str>,
    ) -> Result<SourceRecord, String> {
        let mut connection = self.connection()?;
        let transaction = connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("Unable to start Source check transaction: {error}"))?;
        let now = now_i64();
        let status = if revision.is_some() {
            "available"
        } else {
            "error"
        };
        let affected = transaction
            .execute(
                "UPDATE sources SET
                   resolved_revision = ?2,
                   status = ?3,
                   last_checked_at = ?4,
                   error = ?5,
                   updated_at = ?4
                 WHERE id = ?1",
                params![id, revision, status, now, error_message],
            )
            .map_err(|error| format!("Unable to update Source check: {error}"))?;
        if affected == 0 {
            return Err(format!("Source not found: {id}"));
        }
        let source_name = transaction
            .query_row(
                "SELECT name FROM sources WHERE id = ?1",
                params![id],
                |row| row.get::<_, String>(0),
            )
            .map_err(|error| format!("Unable to read checked Source: {error}"))?;
        let detail = if let Some(revision) = revision {
            format!("{} · {}", source_name, short_revision(revision))
        } else {
            format!(
                "{} · {}",
                source_name,
                error_message.unwrap_or("remote check failed")
            )
        };
        let activity_id = path_id("activity", &format!("source-check:{id}:{now}"));
        insert_activity(
            &transaction,
            &activity_id,
            "source-check",
            if revision.is_some() {
                "success"
            } else {
                "error"
            },
            if revision.is_some() {
                "Git Source 检查完成"
            } else {
                "Git Source 检查失败"
            },
            &detail,
            now,
            Some(id),
        )?;
        transaction
            .commit()
            .map_err(|error| format!("Unable to commit Source check: {error}"))?;
        self.get_source(id)
    }

    pub fn list_activity(&self, limit: usize) -> Result<Vec<ActivityRecord>, String> {
        list_activity_with_connection(&self.connection()?, limit.clamp(1, 500))
    }

    fn connection(&self) -> Result<Connection, String> {
        let connection = Connection::open(&self.database_path)
            .map_err(|error| format!("Unable to open local catalog: {error}"))?;
        connection
            .busy_timeout(Duration::from_secs(5))
            .map_err(|error| format!("Unable to configure catalog timeout: {error}"))?;
        connection
            .pragma_update(None, "foreign_keys", true)
            .map_err(|error| format!("Unable to enable catalog constraints: {error}"))?;
        connection
            .pragma_update(None, "journal_mode", "WAL")
            .map_err(|error| format!("Unable to enable catalog WAL mode: {error}"))?;
        Ok(connection)
    }

    #[cfg(test)]
    fn database_path(&self) -> &std::path::Path {
        &self.database_path
    }
}

fn upsert_state(
    transaction: &rusqlite::Transaction<'_>,
    key: &str,
    payload: &str,
    updated_at: i64,
) -> Result<(), String> {
    transaction
        .execute(
            "INSERT INTO catalog_state(key, payload_json, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
               payload_json = excluded.payload_json,
               updated_at = excluded.updated_at",
            params![key, payload, updated_at],
        )
        .map_err(|error| format!("Unable to update catalog state {key}: {error}"))?;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn insert_activity(
    transaction: &rusqlite::Transaction<'_>,
    id: &str,
    kind: &str,
    status: &str,
    title: &str,
    detail: &str,
    created_at: i64,
    context: Option<&str>,
) -> Result<(), String> {
    transaction
        .execute(
            "INSERT OR REPLACE INTO activity_events(
               id, kind, status, title, detail, created_at, context
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![id, kind, status, title, detail, created_at, context],
        )
        .map_err(|error| format!("Unable to record activity: {error}"))?;
    Ok(())
}

fn list_sources_with_connection(connection: &Connection) -> Result<Vec<SourceRecord>, String> {
    let mut statement = connection
        .prepare(
            "SELECT id, name, url, requested_ref, resolved_revision, status, trust,
                    last_checked_at, error, created_at, updated_at
             FROM sources ORDER BY updated_at DESC, name",
        )
        .map_err(|error| format!("Unable to prepare Source list: {error}"))?;
    let rows = statement
        .query_map([], map_source)
        .map_err(|error| format!("Unable to list Sources: {error}"))?;
    rows.map(|row| row.map_err(|error| format!("Unable to decode Source: {error}")))
        .collect()
}

fn map_source(row: &Row<'_>) -> rusqlite::Result<SourceRecord> {
    Ok(SourceRecord {
        id: row.get(0)?,
        name: row.get(1)?,
        url: row.get(2)?,
        requested_ref: row.get(3)?,
        resolved_revision: row.get(4)?,
        status: row.get(5)?,
        trust: row.get(6)?,
        last_checked_at: row.get::<_, Option<i64>>(7)?.map(i64_to_millis),
        error: row.get(8)?,
        created_at: i64_to_millis(row.get(9)?),
        updated_at: i64_to_millis(row.get(10)?),
    })
}

fn list_activity_with_connection(
    connection: &Connection,
    limit: usize,
) -> Result<Vec<ActivityRecord>, String> {
    let mut statement = connection
        .prepare(
            "SELECT id, kind, status, title, detail, created_at, context
             FROM activity_events ORDER BY created_at DESC, rowid DESC LIMIT ?1",
        )
        .map_err(|error| format!("Unable to prepare activity list: {error}"))?;
    let rows = statement
        .query_map(params![usize_to_i64(limit)], |row| {
            Ok(ActivityRecord {
                id: row.get(0)?,
                kind: row.get(1)?,
                status: row.get(2)?,
                title: row.get(3)?,
                detail: row.get(4)?,
                created_at: i64_to_millis(row.get(5)?),
                context: row.get(6)?,
            })
        })
        .map_err(|error| format!("Unable to list activity: {error}"))?;
    rows.map(|row| row.map_err(|error| format!("Unable to decode activity: {error}")))
        .collect()
}

fn short_revision(revision: &str) -> &str {
    revision.get(..12).unwrap_or(revision)
}

fn usize_to_i64(value: usize) -> i64 {
    i64::try_from(value).unwrap_or(i64::MAX)
}

fn millis_to_i64(value: u128) -> i64 {
    i64::try_from(value).unwrap_or(i64::MAX)
}

fn i64_to_millis(value: i64) -> u128 {
    u128::try_from(value).unwrap_or_default()
}

fn now_i64() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    millis_to_i64(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_millis())
            .unwrap_or_default(),
    )
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::Catalog;
    use crate::{
        models::{DirectoryRoot, SourceInput},
        scanner,
    };

    #[test]
    fn persists_scan_snapshot_directory_preferences_and_sources() {
        let sandbox = tempdir().expect("temp dir");
        let catalog = Catalog::open(sandbox.path().join("state/catalog.db")).expect("catalog");
        assert!(catalog.database_path().exists());
        assert!(
            !catalog
                .bootstrap()
                .expect("fresh bootstrap")
                .directory_preferences_configured
        );

        let root_path = sandbox.path().join("skills");
        let skill_path = root_path.join("review");
        fs::create_dir_all(&skill_path).expect("skill directory");
        fs::write(
            skill_path.join("SKILL.md"),
            "---\nname: review\ndescription: Review a change.\n---\n",
        )
        .expect("manifest");
        let root = DirectoryRoot {
            id: "custom-root".to_string(),
            name: "Test Skills".to_string(),
            path: root_path.to_string_lossy().into_owned(),
            display_path: root_path.to_string_lossy().into_owned(),
            kind: "custom".to_string(),
            exists: true,
            readable: true,
            monitored: true,
            agent_ids: Vec::new(),
        };
        catalog
            .save_directory_preferences(std::slice::from_ref(&root), std::slice::from_ref(&root.id))
            .expect("save directory");

        let report = scanner::scan(vec![root.path.clone()]).expect("scan");
        catalog.publish_scan(&report, "manual").expect("publish");
        let source = catalog
            .upsert_source(&SourceInput {
                id: None,
                name: "Open skills".to_string(),
                url: "https://example.com/open/skills.git".to_string(),
                requested_ref: "main".to_string(),
            })
            .expect("source");
        catalog
            .record_source_check(&source.id, Some("0123456789abcdef"), None)
            .expect("source check");

        let bootstrap = catalog.bootstrap().expect("bootstrap");
        assert_eq!(bootstrap.report.expect("cached report").skills.len(), 1);
        assert_eq!(bootstrap.custom_roots.len(), 1);
        assert_eq!(bootstrap.selected_root_paths, vec![root.path.clone()]);
        assert!(bootstrap.directory_preferences_configured);
        assert_eq!(bootstrap.sources[0].status, "available");
        assert!(bootstrap.activity.len() >= 3);

        catalog
            .save_directory_preferences(std::slice::from_ref(&root), &[])
            .expect("save empty directory selection");
        let empty_selection = catalog.bootstrap().expect("empty selection bootstrap");
        assert!(empty_selection.directory_preferences_configured);
        assert!(empty_selection.selected_root_paths.is_empty());
    }
}
