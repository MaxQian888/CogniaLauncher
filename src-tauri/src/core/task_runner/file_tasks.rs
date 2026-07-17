//! File tasks (mise parity): executable scripts under `cognia-tasks/` or
//! `.cognia/tasks/` next to a manifest layer. The file name (minus
//! extension) is the task name; nested directories namespace it with `:`
//! (`cognia-tasks/ci/lint.ps1` → `ci:lint`). Metadata comes from `#COGNIA
//! key = value` header comments:
//!
//! ```text
//! #COGNIA description = "Run the linter"
//! #COGNIA depends = "build, fmt"
//! #COGNIA sources = "src/**/*.rs"
//! #COGNIA outputs = "target/lint.stamp"
//! ```
//!
//! Trust: file-task contents are NOT hashed (editing a script does not
//! re-prompt — mise model, per the approved directory-level-trust decision),
//! but running ANY task from a directory that provides file tasks requires
//! an explicit trust grant for that directory's manifest layer, even when
//! the manifest itself has no security content (`TrustRegistry::
//! evaluate_strict`).

use crate::config::manifest::TaskConfig;
use std::path::Path;

/// Task directories probed inside each manifest layer's directory.
pub const TASK_DIRS: [&str; 2] = ["cognia-tasks", ".cognia/tasks"];

/// Maximum header lines scanned for `#COGNIA` metadata.
const HEADER_SCAN_LINES: usize = 40;

/// Discover the file tasks under one layer directory. Returns
/// `(task_name, config)` pairs; the config's `run` is the platform-correct
/// invocation of the script file.
pub fn discover_file_tasks(layer_dir: &Path) -> Vec<(String, TaskConfig)> {
    let mut tasks: Vec<(String, TaskConfig)> = Vec::new();
    for task_dir in TASK_DIRS {
        let root = layer_dir.join(task_dir);
        if !root.is_dir() {
            continue;
        }
        for entry in walkdir::WalkDir::new(&root)
            .follow_links(false)
            .into_iter()
            .filter_map(|entry| entry.ok())
        {
            if !entry.file_type().is_file() {
                continue;
            }
            let path = entry.path();
            let Some(name) = task_name_for(&root, path) else {
                continue;
            };
            let Some(command) = script_invocation(path) else {
                continue; // not a runnable script on this platform
            };
            let mut config = parse_header_metadata(path);
            config.run = vec![command];
            // First definition wins within a layer (cognia-tasks/ beats
            // .cognia/tasks/ for the same name).
            if !tasks.iter().any(|(existing, _)| existing == &name) {
                tasks.push((name, config));
            }
        }
    }
    tasks
}

/// `cognia-tasks/ci/lint.ps1` → `ci:lint`.
fn task_name_for(root: &Path, file: &Path) -> Option<String> {
    let relative = file.strip_prefix(root).ok()?;
    let mut segments: Vec<String> = relative
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect();
    let file_name = segments.pop()?;
    let stem = Path::new(&file_name)
        .file_stem()?
        .to_string_lossy()
        .to_string();
    if stem.is_empty() {
        return None;
    }
    segments.push(stem);
    Some(segments.join(":"))
}

/// The shell command that runs the script on this platform. `None` for file
/// types this host cannot execute (e.g. a `.sh` on Windows without a
/// POSIX shell association — we still allow it via `sh` when present).
fn script_invocation(path: &Path) -> Option<String> {
    let quoted = format!("\"{}\"", path.display());
    let extension = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if cfg!(windows) {
        match extension.as_str() {
            "ps1" => Some(format!(
                "powershell -NoProfile -ExecutionPolicy Bypass -File {}",
                quoted
            )),
            "cmd" | "bat" => Some(format!("cmd /C {}", quoted)),
            "sh" => Some(format!("sh {}", quoted)),
            "py" => Some(format!("python {}", quoted)),
            "js" | "mjs" => Some(format!("node {}", quoted)),
            "exe" => Some(quoted),
            _ => None,
        }
    } else {
        match extension.as_str() {
            "ps1" => Some(format!("pwsh -NoProfile -File {}", quoted)),
            "py" => Some(format!("python3 {}", quoted)),
            "js" | "mjs" => Some(format!("node {}", quoted)),
            // Anything else: rely on the shebang / execute bit.
            _ => Some(quoted),
        }
    }
}

/// Parse `#COGNIA key = value` header lines into a TaskConfig (run left
/// empty — the caller fills the invocation).
fn parse_header_metadata(path: &Path) -> TaskConfig {
    let mut config = TaskConfig::default();
    let Ok(content) = std::fs::read_to_string(path) else {
        return config;
    };
    for line in content.lines().take(HEADER_SCAN_LINES) {
        let trimmed = line.trim();
        let Some(rest) = trimmed
            .strip_prefix("#COGNIA")
            .or_else(|| trimmed.strip_prefix("# COGNIA"))
            .or_else(|| trimmed.strip_prefix("//COGNIA"))
            .or_else(|| trimmed.strip_prefix("// COGNIA"))
        else {
            continue;
        };
        let Some((key, value)) = rest.split_once('=') else {
            continue;
        };
        let key = key.trim().to_lowercase();
        let value = value.trim().trim_matches('"').trim_matches('\'');
        match key.as_str() {
            "description" => config.description = Some(value.to_string()),
            "alias" | "aliases" => config.aliases = split_list(value),
            "depends" => config.depends = split_list(value),
            "depends_post" => config.depends_post = split_list(value),
            "wait_for" => config.wait_for = split_list(value),
            "sources" => config.sources = split_list(value),
            "outputs" => config.outputs = split_list(value),
            "platforms" => config.platforms = split_list(value),
            "dir" => config.dir = Some(value.to_string()),
            "shell" => config.shell = Some(value.to_string()),
            "hide" => config.hide = matches!(value, "true" | "1" | "yes"),
            "quiet" => config.quiet = matches!(value, "true" | "1" | "yes"),
            _ => {}
        }
    }
    config
}

fn split_list(value: &str) -> Vec<String> {
    value
        .split(',')
        .map(|item| item.trim().to_string())
        .filter(|item| !item.is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovers_namespaced_tasks_with_metadata() {
        let dir = tempfile::tempdir().unwrap();
        let tasks_root = dir.path().join("cognia-tasks");
        std::fs::create_dir_all(tasks_root.join("ci")).unwrap();
        std::fs::write(
            tasks_root.join("build.ps1"),
            "#COGNIA description = \"Build it\"\n#COGNIA depends = \"fmt, lint\"\nWrite-Host build\n",
        )
        .unwrap();
        std::fs::write(
            tasks_root.join("ci").join("lint.ps1"),
            "#COGNIA sources = \"src/**/*.rs\"\n#COGNIA outputs = \"lint.stamp\"\nWrite-Host lint\n",
        )
        .unwrap();

        let tasks = discover_file_tasks(dir.path());
        let names: Vec<&str> = tasks.iter().map(|(name, _)| name.as_str()).collect();
        assert!(names.contains(&"build"));
        assert!(names.contains(&"ci:lint"));

        let (_, build) = tasks.iter().find(|(n, _)| n == "build").unwrap();
        assert_eq!(build.description.as_deref(), Some("Build it"));
        assert_eq!(build.depends, vec!["fmt", "lint"]);
        assert_eq!(build.run.len(), 1);
        assert!(build.run[0].contains("build.ps1"));

        let (_, lint) = tasks.iter().find(|(n, _)| n == "ci:lint").unwrap();
        assert_eq!(lint.sources, vec!["src/**/*.rs"]);
        assert_eq!(lint.outputs, vec!["lint.stamp"]);
    }

    #[test]
    fn missing_task_dir_yields_nothing() {
        let dir = tempfile::tempdir().unwrap();
        assert!(discover_file_tasks(dir.path()).is_empty());
    }
}
