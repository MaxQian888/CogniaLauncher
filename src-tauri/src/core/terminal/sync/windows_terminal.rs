//! Windows Terminal settings.json adapter.

use super::{strip_jsonc, ImportedProfile, SyncWriteResult, TerminalConfigSource};
use crate::core::terminal::{ExternalProfileRef, ProfileSource, TerminalProfile};
use crate::error::{CogniaError, CogniaResult};
use crate::platform::env::ShellType;
use serde_json::{Map, Value};
use std::path::{Path, PathBuf};

pub struct WindowsTerminalSource;

impl WindowsTerminalSource {
    fn candidate_paths() -> Vec<PathBuf> {
        let mut paths = Vec::new();
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(&local);
            // Store-packaged (stable)
            paths.push(
                base.join("Packages")
                    .join("Microsoft.WindowsTerminal_8wekyb3d8bbwe")
                    .join("LocalState")
                    .join("settings.json"),
            );
            // Store-packaged (preview)
            paths.push(
                base.join("Packages")
                    .join("Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe")
                    .join("LocalState")
                    .join("settings.json"),
            );
            // Unpackaged (Scoop / Chocolatey / portable)
            paths.push(
                base.join("Microsoft")
                    .join("Windows Terminal")
                    .join("settings.json"),
            );
        }
        paths
    }
}

/// Map a WT executable basename to a Cognia shell id (best effort).
fn shell_id_from_exe(exe: &str) -> String {
    let lower = exe.to_lowercase();
    let stem = lower
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(&lower)
        .trim_end_matches(".exe");
    match stem {
        "pwsh" => "pwsh".to_string(),
        "powershell" => "powershell".to_string(),
        "cmd" => "cmd".to_string(),
        "bash" => "bash".to_string(),
        "zsh" => "zsh".to_string(),
        "fish" => "fish".to_string(),
        "nu" => "nushell".to_string(),
        "wsl" => "wsl".to_string(),
        other => other.to_string(),
    }
}

/// Split a WT `commandline` string into argv, honoring double quotes.
fn tokenize_commandline(commandline: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    for c in commandline.chars() {
        match c {
            '"' => in_quotes = !in_quotes,
            ' ' if !in_quotes => {
                if !current.is_empty() {
                    tokens.push(std::mem::take(&mut current));
                }
            }
            _ => current.push(c),
        }
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    tokens
}

/// Quote a token for a WT commandline if it contains spaces.
fn quote_if_needed(token: &str) -> String {
    if token.contains(' ') && !token.starts_with('"') {
        format!("\"{token}\"")
    } else {
        token.to_string()
    }
}

/// Rebuild a WT `commandline` from a profile's shell + args + startup command.
fn build_commandline(profile: &TerminalProfile) -> String {
    let exe = ShellType::from_id(&profile.shell_id)
        .and_then(|s| s.executable_path())
        .unwrap_or_else(|| profile.shell_id.clone());
    let mut parts = vec![quote_if_needed(&exe)];
    for arg in &profile.args {
        parts.push(quote_if_needed(arg));
    }
    if let Some(cmd) = profile
        .startup_command
        .as_deref()
        .map(str::trim)
        .filter(|c| !c.is_empty())
    {
        // Mirror the launch convention for the inner one-off command.
        match ShellType::from_id(&profile.shell_id) {
            Some(ShellType::PowerShell) => {
                parts.push("-Command".to_string());
                parts.push(quote_if_needed(cmd));
            }
            Some(ShellType::Cmd) => {
                parts.push("/C".to_string());
                parts.push(quote_if_needed(cmd));
            }
            _ => {
                parts.push("-c".to_string());
                parts.push(quote_if_needed(cmd));
            }
        }
    }
    parts.join(" ")
}

fn map_profile(entry: &Map<String, Value>) -> Option<ImportedProfile> {
    let name = entry.get("name")?.as_str()?.to_string();
    let guid = entry
        .get("guid")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let commandline = entry
        .get("commandline")
        .and_then(|v| v.as_str())
        .unwrap_or("cmd.exe");
    let tokens = tokenize_commandline(commandline);
    let (shell_id, args) = match tokens.split_first() {
        Some((exe, rest)) => (shell_id_from_exe(exe), rest.to_vec()),
        None => ("cmd".to_string(), Vec::new()),
    };
    let cwd = entry
        .get("startingDirectory")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let color = entry
        .get("tabColor")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let dynamic = entry.contains_key("source");

    let profile = TerminalProfile {
        name: name.clone(),
        shell_id,
        args,
        cwd,
        color,
        source: ProfileSource::WindowsTerminal,
        external_ref: Some(ExternalProfileRef {
            guid: guid.clone(),
            name,
            unknown_keys: Value::Object(entry.clone()),
        }),
        ..Default::default()
    };

    Some(ImportedProfile { profile, dynamic })
}

impl TerminalConfigSource for WindowsTerminalSource {
    fn id(&self) -> &'static str {
        "windows-terminal"
    }
    fn display_name(&self) -> &'static str {
        "Windows Terminal"
    }
    fn profile_source(&self) -> ProfileSource {
        ProfileSource::WindowsTerminal
    }
    fn locate(&self) -> Vec<PathBuf> {
        Self::candidate_paths()
    }

    fn read_profiles(&self, path: &Path) -> CogniaResult<Vec<ImportedProfile>> {
        let raw = std::fs::read_to_string(path)
            .map_err(|e| CogniaError::Internal(format!("Failed to read WT settings: {e}")))?;
        let value: Value = serde_json::from_str(&strip_jsonc(&raw))
            .map_err(|e| CogniaError::Config(format!("Failed to parse WT settings: {e}")))?;
        Ok(parse_profiles_value(&value))
    }

    fn write_profiles(
        &self,
        path: &Path,
        profiles: &[TerminalProfile],
    ) -> CogniaResult<SyncWriteResult> {
        let raw = std::fs::read_to_string(path)
            .map_err(|e| CogniaError::Internal(format!("Failed to read WT settings: {e}")))?;
        let mut root: Value = serde_json::from_str(&strip_jsonc(&raw))
            .map_err(|e| CogniaError::Config(format!("Failed to parse WT settings: {e}")))?;

        let backup_path = backup_file(path)?;
        let (written, skipped) = apply_profiles(&mut root, profiles);

        let serialized = serde_json::to_string_pretty(&root)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize WT settings: {e}")))?;
        std::fs::write(path, serialized)
            .map_err(|e| CogniaError::Internal(format!("Failed to write WT settings: {e}")))?;

        Ok(SyncWriteResult {
            source_id: self.id().to_string(),
            config_path: path.display().to_string(),
            backup_path: Some(backup_path.display().to_string()),
            written,
            skipped,
            preserved_unknown_keys: true,
        })
    }
}

/// Extract profiles from a parsed WT settings value (`profiles.list[]`).
fn parse_profiles_value(value: &Value) -> Vec<ImportedProfile> {
    let list = value
        .get("profiles")
        .and_then(|p| p.get("list"))
        .and_then(|l| l.as_array());
    let Some(list) = list else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|entry| entry.as_object().and_then(map_profile))
        .collect()
}

/// Merge Cognia profiles into the WT settings value's `profiles.list`, returning
/// `(written, skipped)`. Existing entries are matched by guid and have only
/// managed keys overwritten; unknown keys are preserved. Dynamic-source entries
/// are never created here (they regenerate themselves).
fn apply_profiles(root: &mut Value, profiles: &[TerminalProfile]) -> (usize, usize) {
    let mut written = 0;
    let mut skipped = 0;

    // Ensure profiles.list exists as an array.
    let obj = match root.as_object_mut() {
        Some(o) => o,
        None => return (0, profiles.len()),
    };
    let profiles_entry = obj
        .entry("profiles")
        .or_insert_with(|| Value::Object(Map::new()));
    let profiles_obj = match profiles_entry.as_object_mut() {
        Some(o) => o,
        None => {
            *profiles_entry = Value::Object(Map::new());
            profiles_entry.as_object_mut().unwrap()
        }
    };
    let list_entry = profiles_obj
        .entry("list")
        .or_insert_with(|| Value::Array(Vec::new()));
    let list = match list_entry.as_array_mut() {
        Some(l) => l,
        None => {
            *list_entry = Value::Array(Vec::new());
            list_entry.as_array_mut().unwrap()
        }
    };

    for profile in profiles {
        // Only export Cognia-native or WT-sourced profiles.
        if matches!(profile.source, ProfileSource::VsCode) {
            skipped += 1;
            continue;
        }
        let guid = profile.external_ref.as_ref().and_then(|r| r.guid.clone());

        let existing = guid.as_ref().and_then(|g| {
            list.iter_mut()
                .find(|entry| entry.get("guid").and_then(|v| v.as_str()) == Some(g.as_str()))
        });

        if let Some(entry) = existing {
            if let Some(map) = entry.as_object_mut() {
                // Skip dynamically-generated profiles — overwriting them is unsafe.
                if map.contains_key("source") {
                    skipped += 1;
                    continue;
                }
                set_managed_keys(map, profile);
                written += 1;
            }
        } else {
            let mut map = Map::new();
            let new_guid = guid.unwrap_or_else(|| format!("{{{}}}", uuid::Uuid::new_v4()));
            map.insert("guid".to_string(), Value::String(new_guid));
            set_managed_keys(&mut map, profile);
            list.push(Value::Object(map));
            written += 1;
        }
    }

    (written, skipped)
}

/// Overwrite only the keys Cognia manages on a WT profile object.
fn set_managed_keys(map: &mut Map<String, Value>, profile: &TerminalProfile) {
    map.insert("name".to_string(), Value::String(profile.name.clone()));
    map.insert(
        "commandline".to_string(),
        Value::String(build_commandline(profile)),
    );
    match profile
        .cwd
        .as_deref()
        .map(str::trim)
        .filter(|c| !c.is_empty())
    {
        Some(cwd) => {
            map.insert(
                "startingDirectory".to_string(),
                Value::String(cwd.to_string()),
            );
        }
        None => {
            map.remove("startingDirectory");
        }
    }
    match profile.color.as_deref().filter(|c| !c.trim().is_empty()) {
        Some(color) => {
            map.insert("tabColor".to_string(), Value::String(color.to_string()));
        }
        None => {
            map.remove("tabColor");
        }
    }
}

/// Create a timestamped backup copy of a file: `<name>.cognia-bak`.
fn backup_file(path: &Path) -> CogniaResult<PathBuf> {
    let backup = path.with_extension(format!(
        "{}.cognia-bak",
        path.extension().and_then(|e| e.to_str()).unwrap_or("json")
    ));
    std::fs::copy(path, &backup)
        .map_err(|e| CogniaError::Internal(format!("Failed to back up settings: {e}")))?;
    Ok(backup)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r##"{
  // Windows Terminal settings
  "defaultProfile": "{guid-1}",
  "profiles": {
    "defaults": { "fontFace": "Cascadia Mono" },
    "list": [
      {
        "guid": "{guid-1}",
        "name": "PowerShell",
        "commandline": "pwsh.exe -NoLogo",
        "startingDirectory": "C:\\proj",
        "tabColor": "#009999",
        "hidden": false
      },
      {
        "guid": "{guid-wsl}",
        "name": "Ubuntu",
        "source": "Windows.Terminal.Wsl",
        "icon": "ubuntu.png"
      },
    ]
  }
}"##;

    #[test]
    fn reads_static_and_dynamic_profiles() {
        let value: Value = serde_json::from_str(&strip_jsonc(SAMPLE)).unwrap();
        let imported = parse_profiles_value(&value);
        assert_eq!(imported.len(), 2);

        let ps = &imported[0];
        assert_eq!(ps.profile.name, "PowerShell");
        assert_eq!(ps.profile.shell_id, "pwsh");
        assert_eq!(ps.profile.args, vec!["-NoLogo".to_string()]);
        assert_eq!(ps.profile.cwd.as_deref(), Some("C:\\proj"));
        assert_eq!(ps.profile.color.as_deref(), Some("#009999"));
        assert!(!ps.dynamic);
        assert_eq!(
            ps.profile.external_ref.as_ref().unwrap().guid.as_deref(),
            Some("{guid-1}")
        );

        let wsl = &imported[1];
        assert!(wsl.dynamic, "WSL profile with `source` must be dynamic");
    }

    #[test]
    fn write_back_preserves_unknown_keys_and_skips_dynamic() {
        let mut root: Value = serde_json::from_str(&strip_jsonc(SAMPLE)).unwrap();

        // Update the PowerShell profile (matched by guid) and add a new one.
        let mut updated = TerminalProfile {
            name: "PowerShell (edited)".to_string(),
            shell_id: "pwsh".to_string(),
            args: vec!["-NoLogo".to_string()],
            color: Some("#ff0000".to_string()),
            source: ProfileSource::WindowsTerminal,
            ..Default::default()
        };
        updated.external_ref = Some(ExternalProfileRef {
            guid: Some("{guid-1}".to_string()),
            name: "PowerShell".to_string(),
            unknown_keys: Value::Null,
        });

        let added = TerminalProfile {
            name: "New Native".to_string(),
            shell_id: "cmd".to_string(),
            source: ProfileSource::Cognia,
            ..Default::default()
        };

        // Attempt to also write the dynamic WSL profile — must be skipped.
        let mut wsl = TerminalProfile {
            name: "Ubuntu".to_string(),
            shell_id: "wsl".to_string(),
            source: ProfileSource::WindowsTerminal,
            ..Default::default()
        };
        wsl.external_ref = Some(ExternalProfileRef {
            guid: Some("{guid-wsl}".to_string()),
            name: "Ubuntu".to_string(),
            unknown_keys: Value::Null,
        });

        let (written, skipped) = apply_profiles(&mut root, &[updated, added, wsl]);
        assert_eq!(written, 2);
        assert_eq!(skipped, 1);

        let list = root["profiles"]["list"].as_array().unwrap();
        // PowerShell entry updated, unknown key `hidden` preserved.
        let ps = list.iter().find(|e| e["guid"] == "{guid-1}").unwrap();
        assert_eq!(ps["name"], "PowerShell (edited)");
        assert_eq!(ps["tabColor"], "#ff0000");
        assert_eq!(ps["hidden"], false, "unknown key must be preserved");
        // WSL entry untouched (still has its source + icon).
        let wsl_entry = list.iter().find(|e| e["guid"] == "{guid-wsl}").unwrap();
        assert_eq!(wsl_entry["icon"], "ubuntu.png");
        // New native profile appended with a generated guid.
        assert!(list.iter().any(|e| e["name"] == "New Native"));
        // `defaults` block preserved.
        assert_eq!(root["profiles"]["defaults"]["fontFace"], "Cascadia Mono");
    }

    #[test]
    fn build_commandline_includes_args_and_startup() {
        let profile = TerminalProfile {
            shell_id: "cmd".to_string(),
            args: vec!["/X".to_string()],
            startup_command: Some("echo hi".to_string()),
            ..Default::default()
        };
        let cmdline = build_commandline(&profile);
        assert!(cmdline.contains("/X"));
        assert!(cmdline.contains("/C"));
        assert!(cmdline.contains("echo hi"));
    }
}
