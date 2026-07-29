use std::{
    collections::{BTreeMap, BTreeSet, HashSet},
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use walkdir::{DirEntry, WalkDir};

use crate::{
    discovery::{display_path, home_dir, normalized_path_string, path_id, root_metadata},
    models::{ScanIssue, ScanReport, SkillLocation, SkillRecord, SkillVariant},
};

const MAX_ROOTS: usize = 16;
const MAX_SCAN_DEPTH: usize = 12;
const MAX_ENTRIES_PER_ROOT: usize = 25_000;
const MAX_MANIFEST_BYTES: u64 = 512 * 1024;
const MAX_SKILL_FILES: usize = 2_000;
const MAX_SKILL_FILE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_SKILL_TOTAL_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug)]
struct ParsedManifest {
    name: String,
    description: String,
    namespace: Option<String>,
    tags: Vec<String>,
}

#[derive(Debug)]
struct Candidate {
    parsed: ParsedManifest,
    location: SkillLocation,
}

#[derive(Debug)]
struct SkillAccumulator {
    name: String,
    description: String,
    namespace: Option<String>,
    tags: BTreeSet<String>,
    locations: Vec<SkillLocation>,
    agent_ids: BTreeSet<String>,
    variant_counts: BTreeMap<String, usize>,
}

pub fn scan(paths: Vec<String>) -> Result<ScanReport, String> {
    let started = Instant::now();
    let home = home_dir()?;
    let roots = validate_roots(paths, &home)?;
    let mut candidates = Vec::new();
    let mut issues = Vec::new();
    let mut directories_visited = 0usize;
    let mut manifests_found = 0usize;

    for root in &roots {
        let canonical_root = fs::canonicalize(root)
            .map_err(|error| format!("Unable to resolve {}: {error}", root.display()))?;
        let root_path = canonical_root.to_string_lossy().into_owned();
        let root_id = path_id("root", &root_path);
        let (root_name, _root_kind, agent_ids) = root_metadata(&canonical_root);
        let mut entries_seen = 0usize;

        let walker = WalkDir::new(&canonical_root)
            .follow_links(true)
            .max_depth(MAX_SCAN_DEPTH)
            .into_iter()
            .filter_entry(should_visit);

        for result in walker {
            entries_seen += 1;
            if entries_seen > MAX_ENTRIES_PER_ROOT {
                issues.push(ScanIssue {
                    root_path: root_path.clone(),
                    path: None,
                    kind: "limit".to_string(),
                    message: format!(
                        "Stopped after {MAX_ENTRIES_PER_ROOT} entries; narrow this directory to scan it completely"
                    ),
                });
                break;
            }

            let entry = match result {
                Ok(entry) => entry,
                Err(error) => {
                    issues.push(ScanIssue {
                        root_path: root_path.clone(),
                        path: error.path().map(|path| path.to_string_lossy().into_owned()),
                        kind: "io".to_string(),
                        message: error.to_string(),
                    });
                    continue;
                }
            };

            if entry.file_type().is_dir() {
                directories_visited += 1;
                continue;
            }
            if entry.file_name() != "SKILL.md" {
                continue;
            }

            manifests_found += 1;
            let manifest_path = entry.path();
            let skill_directory = manifest_path.parent().unwrap_or(&canonical_root);
            match candidate_from_manifest(
                manifest_path,
                skill_directory,
                &root_id,
                &root_name,
                &agent_ids,
                &home,
            ) {
                Ok(candidate) => candidates.push(candidate),
                Err(message) => issues.push(ScanIssue {
                    root_path: root_path.clone(),
                    path: Some(manifest_path.to_string_lossy().into_owned()),
                    kind: "parse".to_string(),
                    message,
                }),
            }
        }
    }

    let skills = aggregate(candidates);
    Ok(ScanReport {
        scanned_at: now_millis(),
        roots_scanned: roots.len(),
        directories_visited,
        manifests_found,
        skills,
        issues,
        elapsed_ms: started.elapsed().as_millis(),
    })
}

fn validate_roots(paths: Vec<String>, home: &Path) -> Result<Vec<PathBuf>, String> {
    if paths.is_empty() {
        return Err("Select at least one skill directory".to_string());
    }
    if paths.len() > MAX_ROOTS {
        return Err(format!("A scan is limited to {MAX_ROOTS} directories"));
    }

    let canonical_home = fs::canonicalize(home).unwrap_or_else(|_| home.to_path_buf());
    let mut seen = HashSet::new();
    let mut roots = Vec::new();

    for value in paths {
        let path = PathBuf::from(&value);
        if !path.is_absolute() {
            return Err(format!("Skill directory must be absolute: {value}"));
        }
        let canonical = fs::canonicalize(&path)
            .map_err(|error| format!("Unable to access {value}: {error}"))?;
        if !canonical.is_dir() {
            return Err(format!("Skill directory is not a directory: {value}"));
        }
        if canonical.parent().is_none() || canonical == canonical_home {
            return Err(format!(
                "Refusing to scan a broad filesystem root: {}",
                canonical.display()
            ));
        }
        let key = canonical.to_string_lossy().into_owned();
        if seen.insert(key) {
            roots.push(canonical);
        }
    }

    Ok(roots)
}

pub(crate) fn validate_root_paths(paths: Vec<String>) -> Result<Vec<PathBuf>, String> {
    let home = home_dir()?;
    validate_roots(paths, &home)
}

fn should_visit(entry: &DirEntry) -> bool {
    if entry.depth() == 0 {
        return true;
    }
    let name = entry.file_name().to_string_lossy();
    !matches!(
        name.as_ref(),
        ".git"
            | "node_modules"
            | "target"
            | "dist"
            | "build"
            | ".next"
            | ".cache"
            | "__pycache__"
            | ".venv"
            | "venv"
    )
}

fn candidate_from_manifest(
    manifest_path: &Path,
    skill_directory: &Path,
    root_id: &str,
    root_name: &str,
    agent_ids: &[String],
    home: &Path,
) -> Result<Candidate, String> {
    let manifest = read_limited(manifest_path, MAX_MANIFEST_BYTES)
        .map_err(|error| format!("Unable to read SKILL.md: {error}"))?;
    let fallback_name = skill_directory
        .file_name()
        .and_then(|value| value.to_str())
        .filter(|value| !value.is_empty())
        .unwrap_or("unnamed-skill");
    let parsed = parse_manifest(&String::from_utf8_lossy(&manifest), fallback_name);
    let tree_hash = hash_skill_tree(skill_directory)
        .map_err(|error| format!("Unable to fingerprint skill directory: {error}"))?;
    let revision = tree_hash[..8].to_string();
    let location_path = normalized_lexical_path(skill_directory);
    let canonical_location = normalized_path_string(skill_directory);
    let is_symlink = location_path != canonical_location;

    Ok(Candidate {
        parsed,
        location: SkillLocation {
            id: path_id(
                "location",
                &format!("{root_id}:{location_path}:{tree_hash}"),
            ),
            root_id: root_id.to_string(),
            root_name: root_name.to_string(),
            display_path: display_path(skill_directory, home),
            path: location_path,
            revision,
            tree_hash,
            agent_ids: agent_ids.to_vec(),
            is_symlink,
            read_only: is_read_only(skill_directory),
        },
    })
}

fn aggregate(candidates: Vec<Candidate>) -> Vec<SkillRecord> {
    let mut grouped: BTreeMap<String, SkillAccumulator> = BTreeMap::new();

    for candidate in candidates {
        let key = normalize_skill_name(&candidate.parsed.name);
        let entry = grouped.entry(key).or_insert_with(|| SkillAccumulator {
            name: candidate.parsed.name.clone(),
            description: candidate.parsed.description.clone(),
            namespace: candidate.parsed.namespace.clone(),
            tags: BTreeSet::new(),
            locations: Vec::new(),
            agent_ids: BTreeSet::new(),
            variant_counts: BTreeMap::new(),
        });

        if candidate.parsed.description.len() > entry.description.len() {
            entry.description = candidate.parsed.description.clone();
        }
        entry.tags.extend(candidate.parsed.tags);
        entry
            .agent_ids
            .extend(candidate.location.agent_ids.iter().cloned());
        *entry
            .variant_counts
            .entry(candidate.location.tree_hash.clone())
            .or_insert(0) += 1;
        entry.locations.push(candidate.location);
    }

    grouped
        .into_iter()
        .map(|(normalized_name, mut value)| {
            value.locations.sort_by(|a, b| {
                a.root_name
                    .cmp(&b.root_name)
                    .then_with(|| a.path.cmp(&b.path))
            });
            let variants = value
                .variant_counts
                .into_iter()
                .map(|(tree_hash, locations)| SkillVariant {
                    revision: tree_hash[..8].to_string(),
                    tree_hash,
                    locations,
                })
                .collect::<Vec<_>>();
            let health = if variants.len() > 1 {
                "conflict"
            } else if value.locations.iter().any(|location| location.read_only) {
                "warning"
            } else {
                "healthy"
            };

            SkillRecord {
                id: path_id("skill", &normalized_name),
                name: value.name,
                description: value.description,
                namespace: value.namespace,
                source_type: "local".to_string(),
                tags: value.tags.into_iter().collect(),
                locations: value.locations,
                agent_ids: value.agent_ids.into_iter().collect(),
                variants,
                health: health.to_string(),
                enabled: true,
            }
        })
        .collect()
}

fn parse_manifest(content: &str, fallback_name: &str) -> ParsedManifest {
    let mut name = None;
    let mut description = None;
    let mut tags = Vec::new();
    let normalized = content.replace("\r\n", "\n");
    let mut lines = normalized.lines();

    if lines.next().map(str::trim) == Some("---") {
        let frontmatter = lines
            .take_while(|line| line.trim() != "---")
            .collect::<Vec<_>>();
        let mut index = 0usize;
        while index < frontmatter.len() {
            let line = frontmatter[index];
            if line.starts_with(' ') || line.starts_with('\t') {
                index += 1;
                continue;
            }
            let Some((key, raw_value)) = line.split_once(':') else {
                index += 1;
                continue;
            };
            let key = key.trim();
            let raw_value = raw_value.trim();
            match key {
                "name" if !raw_value.is_empty() => {
                    name = Some(unquote(raw_value));
                }
                "description" if raw_value == "|" || raw_value == ">" => {
                    let mut parts = Vec::new();
                    index += 1;
                    while index < frontmatter.len()
                        && (frontmatter[index].starts_with(' ')
                            || frontmatter[index].starts_with('\t')
                            || frontmatter[index].trim().is_empty())
                    {
                        let part = frontmatter[index].trim();
                        if !part.is_empty() {
                            parts.push(part);
                        }
                        index += 1;
                    }
                    description = Some(parts.join(" "));
                    continue;
                }
                "description" if !raw_value.is_empty() => {
                    description = Some(unquote(raw_value));
                }
                "tags" if raw_value.starts_with('[') && raw_value.ends_with(']') => {
                    tags = raw_value[1..raw_value.len() - 1]
                        .split(',')
                        .map(|value| unquote(value.trim()))
                        .filter(|value| !value.is_empty())
                        .collect();
                }
                _ => {}
            }
            index += 1;
        }
    }

    let name = name
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| fallback_name.to_string());
    let description = description
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "No description declared in SKILL.md".to_string());
    let namespace = name
        .split_once(':')
        .map(|(namespace, _)| namespace.to_string())
        .or_else(|| {
            name.split_once('/')
                .map(|(namespace, _)| namespace.to_string())
        });

    ParsedManifest {
        name,
        description,
        namespace,
        tags,
    }
}

fn unquote(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.len() >= 2 {
        let first = trimmed.as_bytes()[0];
        let last = trimmed.as_bytes()[trimmed.len() - 1];
        if (first == b'"' && last == b'"') || (first == b'\'' && last == b'\'') {
            return trimmed[1..trimmed.len() - 1].trim().to_string();
        }
    }
    trimmed.to_string()
}

fn normalize_skill_name(value: &str) -> String {
    let mut normalized = String::new();
    let mut previous_separator = false;
    for character in value.trim().to_lowercase().chars() {
        if character.is_alphanumeric() {
            normalized.push(character);
            previous_separator = false;
        } else if !previous_separator && !normalized.is_empty() {
            normalized.push('-');
            previous_separator = true;
        }
    }
    normalized.trim_end_matches('-').to_string()
}

fn hash_skill_tree(skill_directory: &Path) -> io::Result<String> {
    let mut hasher = blake3::Hasher::new();
    let mut files_seen = 0usize;
    let mut bytes_seen = 0u64;
    let walker = WalkDir::new(skill_directory)
        .follow_links(true)
        .max_depth(MAX_SCAN_DEPTH)
        .into_iter()
        .filter_entry(should_visit);

    for result in walker {
        let entry = match result {
            Ok(entry) => entry,
            Err(error) => {
                hasher.update(error.to_string().as_bytes());
                continue;
            }
        };
        if !entry.file_type().is_file() || entry.file_name() == ".DS_Store" {
            continue;
        }
        files_seen += 1;
        if files_seen > MAX_SKILL_FILES {
            hasher.update(b"skillmesh:file-limit");
            break;
        }

        let metadata = entry.metadata()?;
        let size = metadata.len();
        if size > MAX_SKILL_FILE_BYTES || bytes_seen.saturating_add(size) > MAX_SKILL_TOTAL_BYTES {
            hasher.update(b"skillmesh:skipped-large-file");
            hasher.update(entry.path().to_string_lossy().as_bytes());
            continue;
        }
        bytes_seen += size;
        let relative = entry
            .path()
            .strip_prefix(skill_directory)
            .unwrap_or(entry.path());
        hasher.update(relative.to_string_lossy().as_bytes());
        hasher.update(&[0]);
        let bytes = read_limited(entry.path(), MAX_SKILL_FILE_BYTES)?;
        hasher.update(&bytes);
        hasher.update(&[0xff]);
    }

    Ok(hasher.finalize().to_hex().to_string())
}

fn read_limited(path: &Path, limit: u64) -> io::Result<Vec<u8>> {
    let file = File::open(path)?;
    let mut bytes = Vec::new();
    file.take(limit).read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn normalized_lexical_path(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[cfg(unix)]
fn is_read_only(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    fs::metadata(path)
        .map(|metadata| metadata.permissions().mode() & 0o200 == 0)
        .unwrap_or(true)
}

#[cfg(not(unix))]
fn is_read_only(path: &Path) -> bool {
    fs::metadata(path)
        .map(|metadata| metadata.permissions().readonly())
        .unwrap_or(true)
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::{parse_manifest, scan};

    #[test]
    fn parses_folded_frontmatter() {
        let parsed = parse_manifest(
            "---\nname: design-review\ndescription: >\n  Review a visual system\n  before implementation.\ntags: [design, review]\n---\n",
            "fallback",
        );
        assert_eq!(parsed.name, "design-review");
        assert_eq!(
            parsed.description,
            "Review a visual system before implementation."
        );
        assert_eq!(parsed.tags, vec!["design", "review"]);
    }

    #[test]
    fn aggregates_duplicates_and_marks_revision_conflicts() {
        let sandbox = tempdir().expect("temp dir");
        let root_a = sandbox.path().join("root-a");
        let root_b = sandbox.path().join("root-b");
        let skill_a = root_a.join("review");
        let skill_b = root_b.join("review");
        fs::create_dir_all(&skill_a).expect("skill a");
        fs::create_dir_all(&skill_b).expect("skill b");
        let manifest = "---\nname: review\ndescription: Review changes.\n---\n";
        fs::write(skill_a.join("SKILL.md"), manifest).expect("manifest a");
        fs::write(skill_b.join("SKILL.md"), manifest).expect("manifest b");

        let report = scan(vec![
            root_a.to_string_lossy().into_owned(),
            root_b.to_string_lossy().into_owned(),
        ])
        .expect("scan duplicates");
        assert_eq!(report.skills.len(), 1);
        assert_eq!(report.skills[0].locations.len(), 2);
        assert_eq!(report.skills[0].variants.len(), 1);
        assert_eq!(report.skills[0].health, "healthy");

        fs::write(
            skill_b.join("SKILL.md"),
            "---\nname: review\ndescription: A changed revision.\n---\n",
        )
        .expect("changed manifest");
        let report = scan(vec![
            root_a.to_string_lossy().into_owned(),
            root_b.to_string_lossy().into_owned(),
        ])
        .expect("scan conflict");
        assert_eq!(report.skills[0].variants.len(), 2);
        assert_eq!(report.skills[0].health, "conflict");
    }
}
