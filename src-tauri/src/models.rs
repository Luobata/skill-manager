use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentInstance {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub executable_path: Option<String>,
    pub available: bool,
    pub root_ids: Vec<String>,
    pub accent: String,
    pub initials: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryRoot {
    pub id: String,
    pub name: String,
    pub path: String,
    pub display_path: String,
    pub kind: String,
    pub exists: bool,
    pub readable: bool,
    pub monitored: bool,
    pub agent_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverySnapshot {
    pub agents: Vec<AgentInstance>,
    pub roots: Vec<DirectoryRoot>,
    pub detected_at: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillLocation {
    pub id: String,
    pub root_id: String,
    pub root_name: String,
    pub path: String,
    pub display_path: String,
    pub revision: String,
    pub tree_hash: String,
    pub agent_ids: Vec<String>,
    pub is_symlink: bool,
    pub read_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillVariant {
    pub revision: String,
    pub tree_hash: String,
    pub locations: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillRecord {
    pub id: String,
    pub name: String,
    pub description: String,
    pub namespace: Option<String>,
    pub source_type: String,
    pub tags: Vec<String>,
    pub locations: Vec<SkillLocation>,
    pub agent_ids: Vec<String>,
    pub variants: Vec<SkillVariant>,
    pub health: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanIssue {
    pub root_path: String,
    pub path: Option<String>,
    pub kind: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanReport {
    pub scanned_at: u128,
    pub roots_scanned: usize,
    pub directories_visited: usize,
    pub manifests_found: usize,
    pub skills: Vec<SkillRecord>,
    pub issues: Vec<ScanIssue>,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceInput {
    pub id: Option<String>,
    pub name: String,
    pub url: String,
    pub requested_ref: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceRecord {
    pub id: String,
    pub name: String,
    pub url: String,
    pub requested_ref: String,
    pub resolved_revision: Option<String>,
    pub status: String,
    pub trust: String,
    pub last_checked_at: Option<u128>,
    pub error: Option<String>,
    pub created_at: u128,
    pub updated_at: u128,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityRecord {
    pub id: String,
    pub kind: String,
    pub status: String,
    pub title: String,
    pub detail: String,
    pub created_at: u128,
    pub context: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogBootstrap {
    pub report: Option<ScanReport>,
    pub custom_roots: Vec<DirectoryRoot>,
    pub selected_root_paths: Vec<String>,
    pub directory_preferences_configured: bool,
    pub sources: Vec<SourceRecord>,
    pub activity: Vec<ActivityRecord>,
    pub database_path: String,
    pub schema_version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStatus {
    pub active: bool,
    pub paths: Vec<String>,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RootChangeEvent {
    pub paths: Vec<String>,
    pub occurred_at: u128,
}
