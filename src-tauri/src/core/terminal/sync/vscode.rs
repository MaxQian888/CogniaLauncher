//! VS Code integrated-terminal profiles adapter.
//!
//! Maps `terminal.integrated.profiles.<os>` (a name → profile map) to/from
//! Cognia profiles. `path` may be a string or an array of candidates; `source`
//! ("PowerShell" / "Git Bash") is an alternative to `path`. `env` values may be
//! `null` to remove a variable — preserved verbatim in the lossless write-back.

use super::{strip_jsonc, ImportedProfile, SyncWriteResult, TerminalConfigSource};
use crate::core::terminal::{ExternalProfileRef, ProfileSource, TerminalProfile};
use crate::error::{CogniaError, CogniaResult};
use serde_json::{Map, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub struct VsCodeSource;

/// The `terminal.integrated.profiles.<os>` key for the current platform.
fn os_key() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(target_os = "macos")]
    {
        "osx"
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        "linux"
    }
}

fn profiles_setting_key() -> String {
    format!("terminal.integrated.profiles.{}", os_key())
}

impl VsCodeSource {
    fn candidate_paths() -> Vec<PathBuf> {
        let mut paths = Vec::new();
        #[cfg(target_os = "windows")]
        {
            if let Ok(appdata) = std::env::var("APPDATA") {
                paths.push(
                    PathBuf::from(appdata)
                        .join("Code")
                        .join("User")
                        .join("settings.json"),
                );
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            if let Some(home) = crate::platform::env::dirs_home() {
                #[cfg(target_os = "macos")]
                {
                    paths.push(
                        home.join("Library")
                            .join("Application Support")
                            .join("Code")
                            .join("User")
                            .join("settings.json"),
                    );
                }
                #[cfg(all(unix, not(target_os = "macos")))]
                {
                    paths.push(
                        home.join(".config")
                            .join("Code")
                            .join("User")
                            .join("settings.json"),
                    );
                }
            }
        }
        paths
    }
}

fn shell_id_from_path_or_source(entry: &Map<String, Value>) -> (String, Vec<String>) {
    // Prefer `source` (auto-detected shells), else `path`.
    if let Some(source) = entry.get("source").and_then(|v| v.as_str()) {
        let lowered = source.to_lowercase();
        let id = match lowered.as_str() {
            "powershell" => "powershell".to_string(),
            "git bash" => "bash".to_string(),
            _ => lowered.clone(),
        };
        return (id, Vec::new());
    }
    let path_str = match entry.get("path") {
        Some(Value::String(s)) => Some(s.clone()),
        Some(Value::Array(arr)) => arr.iter().find_map(|v| v.as_str().map(str::to_string)),
        _ => None,
    };
    let exe = path_str.unwrap_or_else(|| "bash".to_string());
    let lower = exe.to_lowercase();
    let stem = lower
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(&lower)
        .trim_end_matches(".exe");
    let id = match stem {
        "pwsh" => "pwsh",
        "powershell" => "powershell",
        "cmd" => "cmd",
        "zsh" => "zsh",
        "fish" => "fish",
        "nu" => "nushell",
        other if other.contains("bash") => "bash",
        other => other,
    };
    (id.to_string(), Vec::new())
}

fn map_profile(name: &str, entry: &Map<String, Value>) -> ImportedProfile {
    let (shell_id, _) = shell_id_from_path_or_source(entry);
    let args = entry
        .get("args")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    // env: keep only string values (null = delete is preserved in unknown_keys).
    let mut env_vars = HashMap::new();
    if let Some(env) = entry.get("env").and_then(|v| v.as_object()) {
        for (k, v) in env {
            if let Some(s) = v.as_str() {
                env_vars.insert(k.clone(), s.to_string());
            }
        }
    }

    let profile = TerminalProfile {
        name: name.to_string(),
        shell_id,
        args,
        env_vars,
        source: ProfileSource::VsCode,
        external_ref: Some(ExternalProfileRef {
            guid: None,
            name: name.to_string(),
            unknown_keys: Value::Object(entry.clone()),
        }),
        ..Default::default()
    };

    ImportedProfile {
        profile,
        dynamic: false,
    }
}

impl TerminalConfigSource for VsCodeSource {
    fn id(&self) -> &'static str {
        "vscode"
    }
    fn display_name(&self) -> &'static str {
        "VS Code"
    }
    fn profile_source(&self) -> ProfileSource {
        ProfileSource::VsCode
    }
    fn locate(&self) -> Vec<PathBuf> {
        Self::candidate_paths()
    }

    fn read_profiles(&self, path: &Path) -> CogniaResult<Vec<ImportedProfile>> {
        let raw = std::fs::read_to_string(path)
            .map_err(|e| CogniaError::Internal(format!("Failed to read VS Code settings: {e}")))?;
        let value: Value = serde_json::from_str(&strip_jsonc(&raw))
            .map_err(|e| CogniaError::Config(format!("Failed to parse VS Code settings: {e}")))?;
        Ok(parse_profiles_value(&value))
    }

    fn write_profiles(
        &self,
        path: &Path,
        profiles: &[TerminalProfile],
    ) -> CogniaResult<SyncWriteResult> {
        let raw = std::fs::read_to_string(path)
            .map_err(|e| CogniaError::Internal(format!("Failed to read VS Code settings: {e}")))?;
        let mut root: Value = serde_json::from_str(&strip_jsonc(&raw))
            .map_err(|e| CogniaError::Config(format!("Failed to parse VS Code settings: {e}")))?;

        let backup = path.with_extension("json.cognia-bak");
        std::fs::copy(path, &backup)
            .map_err(|e| CogniaError::Internal(format!("Failed to back up settings: {e}")))?;

        let (written, skipped) = apply_profiles(&mut root, profiles);

        let serialized = serde_json::to_string_pretty(&root).map_err(|e| {
            CogniaError::Config(format!("Failed to serialize VS Code settings: {e}"))
        })?;
        std::fs::write(path, serialized)
            .map_err(|e| CogniaError::Internal(format!("Failed to write VS Code settings: {e}")))?;

        Ok(SyncWriteResult {
            source_id: self.id().to_string(),
            config_path: path.display().to_string(),
            backup_path: Some(backup.display().to_string()),
            written,
            skipped,
            preserved_unknown_keys: true,
        })
    }
}

fn parse_profiles_value(value: &Value) -> Vec<ImportedProfile> {
    let Some(map) = value
        .get(profiles_setting_key())
        .and_then(|v| v.as_object())
    else {
        return Vec::new();
    };
    map.iter()
        .filter_map(|(name, entry)| entry.as_object().map(|obj| map_profile(name, obj)))
        .collect()
}

fn apply_profiles(root: &mut Value, profiles: &[TerminalProfile]) -> (usize, usize) {
    let mut written = 0;
    let mut skipped = 0;

    let obj = match root.as_object_mut() {
        Some(o) => o,
        None => return (0, profiles.len()),
    };
    let key = profiles_setting_key();
    let profiles_entry = obj.entry(key).or_insert_with(|| Value::Object(Map::new()));
    let map = match profiles_entry.as_object_mut() {
        Some(m) => m,
        None => {
            *profiles_entry = Value::Object(Map::new());
            profiles_entry.as_object_mut().unwrap()
        }
    };

    for profile in profiles {
        if matches!(profile.source, ProfileSource::WindowsTerminal) {
            skipped += 1;
            continue;
        }
        // Start from the existing entry (preserving unknown keys) or a fresh object.
        let mut entry = map
            .get(&profile.name)
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();
        set_managed_keys(&mut entry, profile);
        map.insert(profile.name.clone(), Value::Object(entry));
        written += 1;
    }

    (written, skipped)
}

/// Overwrite the keys Cognia manages on a VS Code profile entry.
fn set_managed_keys(entry: &mut Map<String, Value>, profile: &TerminalProfile) {
    // Prefer keeping an existing `source`; otherwise set an explicit `path`.
    if !entry.contains_key("source") {
        entry.insert("path".to_string(), Value::String(profile.shell_id.clone()));
    }
    entry.insert(
        "args".to_string(),
        Value::Array(profile.args.iter().cloned().map(Value::String).collect()),
    );
    if !profile.env_vars.is_empty() {
        // Merge our string vars over any existing env, preserving null-delete entries.
        let mut env = entry
            .get("env")
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();
        for (k, v) in &profile.env_vars {
            env.insert(k.clone(), Value::String(v.clone()));
        }
        entry.insert("env".to_string(), Value::Object(env));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> String {
        // Use the current OS key so the test is platform-stable.
        format!(
            r#"{{
  // VS Code user settings
  "editor.fontSize": 14,
  "terminal.integrated.profiles.{os}": {{
    "PowerShell -NoProfile": {{ "source": "PowerShell", "args": ["-NoProfile"], "icon": "terminal-powershell" }},
    "bash-login": {{ "path": "/bin/bash", "args": ["-l"], "env": {{ "FOO": "bar", "BAZ": null }} }},
  }},
  "terminal.integrated.defaultProfile.{os}": "bash-login",
}}"#,
            os = os_key()
        )
    }

    #[test]
    fn reads_source_and_path_profiles() {
        let value: Value = serde_json::from_str(&strip_jsonc(&sample())).unwrap();
        let imported = parse_profiles_value(&value);
        assert_eq!(imported.len(), 2);

        let ps = imported
            .iter()
            .find(|p| p.profile.name == "PowerShell -NoProfile")
            .unwrap();
        assert_eq!(ps.profile.shell_id, "powershell");
        assert_eq!(ps.profile.args, vec!["-NoProfile".to_string()]);

        let bash = imported
            .iter()
            .find(|p| p.profile.name == "bash-login")
            .unwrap();
        assert_eq!(bash.profile.shell_id, "bash");
        assert_eq!(bash.profile.args, vec!["-l".to_string()]);
        assert_eq!(
            bash.profile.env_vars.get("FOO").map(String::as_str),
            Some("bar")
        );
        // null env value is not mapped into env_vars but preserved in unknown_keys.
        assert!(!bash.profile.env_vars.contains_key("BAZ"));
        let unknown = &bash.profile.external_ref.as_ref().unwrap().unknown_keys;
        assert!(unknown["env"]["BAZ"].is_null());
    }

    #[test]
    fn write_back_preserves_other_settings_and_null_env() {
        let mut root: Value = serde_json::from_str(&strip_jsonc(&sample())).unwrap();

        let edited = TerminalProfile {
            name: "bash-login".to_string(),
            shell_id: "/bin/bash".to_string(),
            args: vec!["-l".to_string(), "-i".to_string()],
            env_vars: HashMap::from([("FOO".to_string(), "updated".to_string())]),
            source: ProfileSource::VsCode,
            ..Default::default()
        };

        let (written, _skipped) = apply_profiles(&mut root, &[edited]);
        assert_eq!(written, 1);

        // Unrelated settings preserved.
        assert_eq!(root["editor.fontSize"], 14);
        let key = profiles_setting_key();
        let entry = &root[&key]["bash-login"];
        assert_eq!(entry["args"][1], "-i");
        assert_eq!(entry["env"]["FOO"], "updated");
        // The null-delete entry survives the round-trip.
        assert!(entry["env"]["BAZ"].is_null());
    }

    #[test]
    fn skips_windows_terminal_sourced_profiles() {
        let mut root: Value = serde_json::from_str(&strip_jsonc(&sample())).unwrap();
        let wt = TerminalProfile {
            name: "from-wt".to_string(),
            source: ProfileSource::WindowsTerminal,
            ..Default::default()
        };
        let (written, skipped) = apply_profiles(&mut root, &[wt]);
        assert_eq!(written, 0);
        assert_eq!(skipped, 1);
    }
}
