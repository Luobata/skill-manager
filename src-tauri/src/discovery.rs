use std::{
    collections::BTreeMap,
    env, fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use crate::models::{AgentInstance, DirectoryRoot, DiscoverySnapshot};

#[derive(Clone, Copy)]
struct AdapterDefinition {
    id: &'static str,
    name: &'static str,
    kind: &'static str,
    executable: &'static str,
    root_suffix: &'static str,
    root_name: &'static str,
    accent: &'static str,
    initials: &'static str,
    note: &'static str,
}

const ADAPTERS: [AdapterDefinition; 6] = [
    AdapterDefinition {
        id: "codex",
        name: "Codex",
        kind: "codex",
        executable: "codex",
        root_suffix: ".codex/skills",
        root_name: "Codex Skills",
        accent: "blue",
        initials: "CX",
        note: "OpenAI Codex local skill directory",
    },
    AdapterDefinition {
        id: "claude-code",
        name: "Claude Code",
        kind: "claude",
        executable: "claude",
        root_suffix: ".claude/skills",
        root_name: "Claude Skills",
        accent: "orange",
        initials: "CL",
        note: "Claude-compatible local skill directory",
    },
    AdapterDefinition {
        id: "claude-kimi",
        name: "Claude · Kimi",
        kind: "claude-kimi",
        executable: "claude-kimi",
        root_suffix: ".claude/skills",
        root_name: "Claude Skills",
        accent: "violet",
        initials: "KM",
        note: "Claude-compatible Kimi alias; shell-only aliases may require manual confirmation",
    },
    AdapterDefinition {
        id: "opencode",
        name: "OpenCode",
        kind: "opencode",
        executable: "opencode",
        root_suffix: ".config/opencode/skills",
        root_name: "OpenCode Skills",
        accent: "green",
        initials: "OC",
        note: "OpenCode local skill directory",
    },
    AdapterDefinition {
        id: "cursor",
        name: "Cursor",
        kind: "cursor",
        executable: "cursor",
        root_suffix: ".cursor/skills",
        root_name: "Cursor Skills",
        accent: "slate",
        initials: "CU",
        note: "Cursor local skill directory",
    },
    AdapterDefinition {
        id: "gemini-cli",
        name: "Gemini CLI",
        kind: "gemini",
        executable: "gemini",
        root_suffix: ".gemini/skills",
        root_name: "Gemini Skills",
        accent: "cyan",
        initials: "GE",
        note: "Gemini CLI local skill directory",
    },
];

#[derive(Debug)]
struct RootDraft {
    name: String,
    path: PathBuf,
    kind: String,
    agent_ids: Vec<String>,
}

pub fn discover() -> Result<DiscoverySnapshot, String> {
    let home = home_dir()?;
    let mut agents = Vec::with_capacity(ADAPTERS.len());
    let mut root_drafts: BTreeMap<String, RootDraft> = BTreeMap::new();

    for adapter in ADAPTERS {
        let root_path = home.join(adapter.root_suffix);
        let executable_path = find_executable(adapter.executable);
        let root_exists = root_path.is_dir();
        let available = executable_path.is_some();

        if root_exists || available {
            let key = normalized_path_string(&root_path);
            let draft = root_drafts.entry(key).or_insert_with(|| RootDraft {
                name: adapter.root_name.to_string(),
                path: root_path.clone(),
                kind: "agent".to_string(),
                agent_ids: Vec::new(),
            });
            if !draft.agent_ids.iter().any(|id| id == adapter.id) {
                draft.agent_ids.push(adapter.id.to_string());
            }
        }

        agents.push(AgentInstance {
            id: adapter.id.to_string(),
            name: adapter.name.to_string(),
            kind: adapter.kind.to_string(),
            executable_path: executable_path.map(|path| path.to_string_lossy().into_owned()),
            available,
            root_ids: Vec::new(),
            accent: adapter.accent.to_string(),
            initials: adapter.initials.to_string(),
            note: adapter.note.to_string(),
        });
    }

    let shared_path = home.join(".agents/skills");
    if shared_path.is_dir() {
        root_drafts.insert(
            normalized_path_string(&shared_path),
            RootDraft {
                name: "Shared Agent Skills".to_string(),
                path: shared_path,
                kind: "shared".to_string(),
                agent_ids: Vec::new(),
            },
        );
    }

    let mut roots = root_drafts
        .into_values()
        .map(|draft| directory_root(draft, &home))
        .collect::<Vec<_>>();
    roots.sort_by(|a, b| a.name.cmp(&b.name).then(a.path.cmp(&b.path)));

    for agent in &mut agents {
        agent.root_ids = roots
            .iter()
            .filter(|root| root.agent_ids.iter().any(|id| id == &agent.id))
            .map(|root| root.id.clone())
            .collect();
    }

    agents.sort_by(|a, b| {
        b.available
            .cmp(&a.available)
            .then_with(|| a.name.cmp(&b.name))
    });

    Ok(DiscoverySnapshot {
        agents,
        roots,
        detected_at: now_millis(),
    })
}

fn directory_root(draft: RootDraft, home: &Path) -> DirectoryRoot {
    let exists = draft.path.is_dir();
    let readable = exists && fs::read_dir(&draft.path).is_ok();
    let path = normalized_path_string(&draft.path);

    DirectoryRoot {
        id: path_id("root", &path),
        name: draft.name,
        display_path: display_path(&draft.path, home),
        path,
        kind: draft.kind,
        exists,
        readable,
        monitored: false,
        agent_ids: draft.agent_ids,
    }
}

pub fn home_dir() -> Result<PathBuf, String> {
    env::var_os("HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .ok_or_else(|| "Unable to resolve the current user home directory".to_string())
}

pub fn display_path(path: &Path, home: &Path) -> String {
    if let Ok(relative) = path.strip_prefix(home) {
        if relative.as_os_str().is_empty() {
            return "~".to_string();
        }
        return format!("~/{}", relative.to_string_lossy());
    }
    path.to_string_lossy().into_owned()
}

pub fn path_id(prefix: &str, value: &str) -> String {
    let digest = blake3::hash(value.as_bytes()).to_hex().to_string();
    format!("{prefix}-{}", &digest[..12])
}

pub fn normalized_path_string(path: &Path) -> String {
    fs::canonicalize(path)
        .unwrap_or_else(|_| path.to_path_buf())
        .to_string_lossy()
        .into_owned()
}

pub fn root_metadata(path: &Path) -> (String, String, Vec<String>) {
    let value = path.to_string_lossy();
    for adapter in ADAPTERS {
        if value.ends_with(adapter.root_suffix) {
            let agent_ids = ADAPTERS
                .iter()
                .filter(|candidate| candidate.root_suffix == adapter.root_suffix)
                .map(|candidate| candidate.id.to_string())
                .collect();
            return (
                adapter.root_name.to_string(),
                "agent".to_string(),
                agent_ids,
            );
        }
    }
    if value.ends_with(".agents/skills") {
        return (
            "Shared Agent Skills".to_string(),
            "shared".to_string(),
            Vec::new(),
        );
    }
    let name = path
        .file_name()
        .and_then(|value| value.to_str())
        .filter(|value| !value.is_empty())
        .unwrap_or("Custom directory");
    (name.to_string(), "custom".to_string(), Vec::new())
}

fn find_executable(name: &str) -> Option<PathBuf> {
    let path_value = env::var_os("PATH")?;
    env::split_paths(&path_value)
        .map(|directory| directory.join(name))
        .find(|candidate| candidate.is_file())
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}
