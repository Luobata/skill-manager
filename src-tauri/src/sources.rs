use std::{
    io::Read,
    process::{Command, Stdio},
    thread,
    time::Duration,
};

use wait_timeout::ChildExt;

use crate::models::{SourceInput, SourceRecord};

const GIT_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_GIT_OUTPUT: u64 = 64 * 1024;

pub fn validate_input(mut input: SourceInput) -> Result<SourceInput, String> {
    input.name = input.name.trim().to_string();
    input.url = input.url.trim().to_string();
    input.requested_ref = input.requested_ref.trim().to_string();
    if input.requested_ref.is_empty() {
        input.requested_ref = "HEAD".to_string();
    }

    validate_plain_field("Source name", &input.name, 1, 80)?;
    validate_plain_field("Git URL", &input.url, 8, 2_048)?;
    validate_plain_field("Git ref", &input.requested_ref, 1, 200)?;
    validate_git_url(&input.url)?;
    validate_git_ref(&input.requested_ref)?;
    Ok(input)
}

pub fn check_remote(source: &SourceRecord) -> Result<String, String> {
    validate_git_url(&source.url)?;
    validate_git_ref(&source.requested_ref)?;

    let mut child = Command::new("git")
        .arg("-c")
        .arg("protocol.file.allow=never")
        .arg("-c")
        .arg("protocol.ext.allow=never")
        .arg("ls-remote")
        .arg("--exit-code")
        .arg("--quiet")
        .arg(&source.url)
        .arg(&source.requested_ref)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "Never")
        .env("GIT_ASKPASS", "true")
        .env("GIT_SSH_COMMAND", "ssh -oBatchMode=yes -oConnectTimeout=10")
        .env("SSH_ASKPASS_REQUIRE", "never")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Unable to start system Git: {error}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Unable to capture Git output".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Unable to capture Git diagnostics".to_string())?;
    let stdout_task = thread::spawn(move || read_limited(stdout));
    let stderr_task = thread::spawn(move || read_limited(stderr));

    let status = match child
        .wait_timeout(GIT_TIMEOUT)
        .map_err(|error| format!("Unable to wait for Git: {error}"))?
    {
        Some(status) => status,
        None => {
            let _ = child.kill();
            let _ = child.wait();
            let _ = stdout_task.join();
            let _ = stderr_task.join();
            return Err("Git remote check timed out after 15 seconds".to_string());
        }
    };
    let stdout = stdout_task
        .join()
        .map_err(|_| "Git output reader stopped unexpectedly".to_string())??;
    let stderr = stderr_task
        .join()
        .map_err(|_| "Git diagnostic reader stopped unexpectedly".to_string())??;

    if !status.success() {
        let detail = sanitize_git_error(&String::from_utf8_lossy(&stderr), &source.url);
        return Err(if detail.is_empty() {
            match status.code() {
                Some(2) => format!("Ref not found: {}", source.requested_ref),
                Some(code) => format!("Git remote check failed with exit code {code}"),
                None => "Git remote check was interrupted".to_string(),
            }
        } else {
            detail
        });
    }

    parse_revision(&String::from_utf8_lossy(&stdout))
        .ok_or_else(|| format!("No revision matched ref {}", source.requested_ref))
}

fn parse_revision(output: &str) -> Option<String> {
    let revisions = output
        .lines()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            let candidate = fields.next()?;
            let reference = fields.next().unwrap_or_default();
            let valid_hash = (candidate.len() == 40 || candidate.len() == 64)
                && candidate
                    .chars()
                    .all(|character| character.is_ascii_hexdigit());
            valid_hash.then_some((candidate, reference))
        })
        .collect::<Vec<_>>();
    revisions
        .iter()
        .find(|(_, reference)| reference.ends_with("^{}"))
        .or_else(|| revisions.first())
        .map(|(revision, _)| (*revision).to_string())
}

fn validate_plain_field(
    label: &str,
    value: &str,
    minimum: usize,
    maximum: usize,
) -> Result<(), String> {
    if value.len() < minimum || value.len() > maximum {
        return Err(format!(
            "{label} must contain between {minimum} and {maximum} characters"
        ));
    }
    if value.chars().any(char::is_control) {
        return Err(format!("{label} cannot contain control characters"));
    }
    Ok(())
}

fn validate_git_url(url: &str) -> Result<(), String> {
    if url.starts_with('-') || url.chars().any(char::is_whitespace) {
        return Err("Git URL contains unsupported characters".to_string());
    }
    if let Some(rest) = url.strip_prefix("https://") {
        let authority = rest.split('/').next().unwrap_or_default();
        if authority.is_empty() || authority.contains('@') {
            return Err(
                "HTTPS Git URLs must not contain embedded usernames or credentials".to_string(),
            );
        }
        return Ok(());
    }
    if let Some(rest) = url.strip_prefix("ssh://") {
        let authority = rest.split('/').next().unwrap_or_default();
        if authority.is_empty() {
            return Err("SSH Git URL is missing a host".to_string());
        }
        if authority
            .split('@')
            .next()
            .is_some_and(|userinfo| userinfo.contains(':'))
        {
            return Err("SSH Git URLs must not contain embedded passwords".to_string());
        }
        return Ok(());
    }
    if let Some((user_and_host, path)) = url.split_once(':') {
        if user_and_host.contains('@') && !path.is_empty() && !path.starts_with('/') {
            return Ok(());
        }
    }
    Err("Use an HTTPS or SSH Git URL; local, ext and insecure protocols are blocked".to_string())
}

fn validate_git_ref(reference: &str) -> Result<(), String> {
    if reference == "HEAD" {
        return Ok(());
    }
    let invalid_character = reference.chars().any(|character| {
        character.is_whitespace()
            || character.is_control()
            || matches!(character, '~' | '^' | ':' | '?' | '*' | '[' | '\\')
    });
    let invalid_shape = reference.starts_with(['-', '/', '.'])
        || reference.ends_with(['/', '.'])
        || reference.contains("..")
        || reference.contains("//")
        || reference.contains("@{")
        || reference.ends_with(".lock");
    if invalid_character || invalid_shape {
        return Err("Git ref contains a disallowed ref-name sequence".to_string());
    }
    Ok(())
}

fn read_limited(mut reader: impl Read) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    reader
        .by_ref()
        .take(MAX_GIT_OUTPUT)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Unable to read Git output: {error}"))?;
    Ok(bytes)
}

fn sanitize_git_error(value: &str, url: &str) -> String {
    let flattened = value
        .replace(url, "[remote]")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join(" · ");
    let mut result = flattened.chars().take(360).collect::<String>();
    if flattened.chars().count() > 360 {
        result.push('…');
    }
    result
}

#[cfg(test)]
mod tests {
    use super::{parse_revision, validate_input};
    use crate::models::SourceInput;

    fn input(url: &str, reference: &str) -> SourceInput {
        SourceInput {
            id: None,
            name: "Team skills".to_string(),
            url: url.to_string(),
            requested_ref: reference.to_string(),
        }
    }

    #[test]
    fn accepts_https_ssh_and_scp_style_urls() {
        assert!(validate_input(input("https://github.com/openai/skills", "main")).is_ok());
        assert!(validate_input(input("ssh://git@github.com/openai/skills", "v1.2.0")).is_ok());
        assert!(validate_input(input("git@github.com:openai/skills.git", "HEAD")).is_ok());
    }

    #[test]
    fn rejects_credentials_insecure_protocols_and_invalid_refs() {
        assert!(validate_input(input("https://token@github.com/openai/skills", "main")).is_err());
        assert!(validate_input(input("http://github.com/openai/skills", "main")).is_err());
        assert!(validate_input(input("file:///tmp/skills", "main")).is_err());
        assert!(validate_input(input("https://github.com/openai/skills", "../main")).is_err());
    }

    #[test]
    fn prefers_a_peeled_annotated_tag_revision() {
        let output = concat!(
            "1111111111111111111111111111111111111111\trefs/tags/v1.0\n",
            "2222222222222222222222222222222222222222\trefs/tags/v1.0^{}\n"
        );
        assert_eq!(
            parse_revision(output).as_deref(),
            Some("2222222222222222222222222222222222222222")
        );
    }
}
