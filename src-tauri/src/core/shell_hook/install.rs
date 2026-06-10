use super::generate::{hook_snippet, is_supported};
use super::types::*;
use crate::platform::env::ShellType;
use std::path::Path;

/// Shells surfaced in the shell-integration UI (supported + cmd for the note).
pub const KNOWN_SHELLS: [ShellType; 5] = [
    ShellType::Bash,
    ShellType::Zsh,
    ShellType::Fish,
    ShellType::PowerShell,
    ShellType::Cmd,
];

fn unsupported_note(shell: ShellType) -> Option<String> {
    match shell {
        ShellType::Cmd => Some(
            "cmd.exe has no prompt/cd hook; use PowerShell for automatic activation, \
             or rely on PATH shims."
                .to_string(),
        ),
        _ if !is_supported(shell) => Some(format!(
            "Automatic activation is not supported for {} yet.",
            shell.display_name()
        )),
        _ => None,
    }
}

fn is_installed(path: Option<&Path>) -> bool {
    path.and_then(|p| std::fs::read_to_string(p).ok())
        .map(|content| content.contains(HOOK_MARKER_BEGIN))
        .unwrap_or(false)
}

/// Current install status for a single shell.
pub fn status_for(shell: ShellType) -> HookInstallStatus {
    let config = shell.config_file();
    let config_path = config.as_ref().map(|p| p.display().to_string());
    HookInstallStatus {
        shell: shell.id().to_string(),
        installed: is_installed(config.as_deref()),
        supported: is_supported(shell),
        config_path,
        note: unsupported_note(shell),
    }
}

/// Install status across all known shells.
pub fn all_status() -> Vec<HookInstallStatus> {
    KNOWN_SHELLS.iter().map(|s| status_for(*s)).collect()
}

/// Replace the existing fenced hook block, or strip it when `replacement` is empty.
pub(super) fn rewrite_block(content: &str, replacement: &str) -> String {
    let mut out: Vec<&str> = Vec::new();
    let mut skipping = false;
    let mut replaced = false;
    for line in content.lines() {
        if line.trim() == HOOK_MARKER_BEGIN {
            skipping = true;
            continue;
        }
        if line.trim() == HOOK_MARKER_END {
            skipping = false;
            if !replacement.is_empty() && !replaced {
                out.push(replacement);
                replaced = true;
            }
            continue;
        }
        if !skipping {
            out.push(line);
        }
    }
    let mut joined = out.join("\n");
    // Trim a trailing run of blank lines, then re-terminate with a newline.
    while joined.ends_with('\n') || joined.ends_with(' ') {
        joined.pop();
    }
    if !joined.is_empty() {
        joined.push('\n');
    }
    joined
}

/// Install (or refresh) the hook into the shell's primary rc file.
pub async fn install_hook(shell: ShellType) -> Result<HookInstallStatus, String> {
    if !is_supported(shell) {
        return Ok(status_for(shell));
    }

    let path = shell
        .config_file()
        .ok_or_else(|| format!("No config file path for {}", shell.display_name()))?;
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create config directory: {}", e))?;
    }

    let snippet = hook_snippet(shell).snippet;
    let existing = tokio::fs::read_to_string(&path).await.unwrap_or_default();

    let new_content = if existing.contains(HOOK_MARKER_BEGIN) {
        // Refresh the existing block so the baked-in exe path stays current.
        rewrite_block(&existing, &snippet)
    } else {
        let mut content = existing;
        if !content.is_empty() && !content.ends_with('\n') {
            content.push('\n');
        }
        if !content.is_empty() {
            content.push('\n');
        }
        content.push_str(&snippet);
        content.push('\n');
        content
    };

    tokio::fs::write(&path, new_content)
        .await
        .map_err(|e| format!("Failed to write shell config: {}", e))?;

    Ok(status_for(shell))
}

/// Remove the hook block from the shell's primary rc file.
pub async fn uninstall_hook(shell: ShellType) -> Result<HookInstallStatus, String> {
    if let Some(path) = shell.config_file() {
        if let Ok(existing) = tokio::fs::read_to_string(&path).await {
            if existing.contains(HOOK_MARKER_BEGIN) {
                let stripped = rewrite_block(&existing, "");
                tokio::fs::write(&path, stripped)
                    .await
                    .map_err(|e| format!("Failed to write shell config: {}", e))?;
            }
        }
    }
    Ok(status_for(shell))
}
