//! Bidirectional config sync between Cognia terminal profiles and external
//! terminal configs (Windows Terminal, VS Code) — Workstream 2.
//!
//! Each source implements [`TerminalConfigSource`]. Import maps the external
//! profile shape into our canonical [`TerminalProfile`] (Layer A session spec +
//! a per-host appearance bag), preserving the original entry's unknown keys in
//! `external_ref.unknown_keys` so write-back never clobbers keys we do not model.

pub mod vscode;
pub mod windows_terminal;

use crate::core::terminal::{ProfileSource, TerminalProfile};
use crate::error::CogniaResult;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// A profile read from an external source, mapped into our model.
#[derive(Debug, Clone)]
pub struct ImportedProfile {
    /// The mapped Cognia profile (with `source` and `external_ref` populated).
    pub profile: TerminalProfile,
    /// Whether the source marked this as a dynamically-generated profile
    /// (e.g. WT `source` field). Such profiles are imported but never written back.
    pub dynamic: bool,
}

/// A located external config source.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSource {
    pub id: String,
    pub name: String,
    pub available: bool,
    pub config_path: Option<String>,
    pub profile_count: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SyncEntryKind {
    Add,
    Update,
    Conflict,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPreviewEntry {
    pub name: String,
    pub guid: Option<String>,
    pub kind: SyncEntryKind,
    pub target_profile_id: Option<String>,
    pub source: ProfileSource,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncPreview {
    pub source_id: String,
    pub config_path: Option<String>,
    pub to_add: Vec<SyncPreviewEntry>,
    pub to_update: Vec<SyncPreviewEntry>,
    pub conflicts: Vec<SyncPreviewEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncWriteResult {
    pub source_id: String,
    pub config_path: String,
    pub backup_path: Option<String>,
    pub written: usize,
    pub skipped: usize,
    pub preserved_unknown_keys: bool,
}

/// A source of terminal profiles that can be imported from and written back to.
pub trait TerminalConfigSource {
    fn id(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    fn profile_source(&self) -> ProfileSource;
    /// Candidate settings file paths, in priority order.
    fn locate(&self) -> Vec<PathBuf>;
    /// Read and map profiles from the given settings file.
    fn read_profiles(&self, path: &Path) -> CogniaResult<Vec<ImportedProfile>>;
    /// Write the given Cognia profiles back into the settings file losslessly.
    fn write_profiles(
        &self,
        path: &Path,
        profiles: &[TerminalProfile],
    ) -> CogniaResult<SyncWriteResult>;
}

/// The registered config sources.
pub fn sources() -> Vec<Box<dyn TerminalConfigSource>> {
    vec![
        Box::new(windows_terminal::WindowsTerminalSource),
        Box::new(vscode::VsCodeSource),
    ]
}

fn find_source(id: &str) -> Option<Box<dyn TerminalConfigSource>> {
    sources().into_iter().find(|s| s.id() == id)
}

/// First existing candidate path for a source.
pub fn resolve_path(source: &dyn TerminalConfigSource) -> Option<PathBuf> {
    source.locate().into_iter().find(|p| p.exists())
}

/// List all sources with availability and profile counts.
pub fn list_sources() -> Vec<SyncSource> {
    sources()
        .iter()
        .map(|source| {
            let path = resolve_path(source.as_ref());
            let profile_count = path
                .as_ref()
                .and_then(|p| source.read_profiles(p).ok())
                .map(|v| v.len())
                .unwrap_or(0);
            SyncSource {
                id: source.id().to_string(),
                name: source.display_name().to_string(),
                available: path.is_some(),
                config_path: path.map(|p| p.display().to_string()),
                profile_count,
            }
        })
        .collect()
}

/// The match key for linking an imported profile to an existing Cognia profile:
/// `(source, guid)` when a guid is present, otherwise `(source, name)`.
fn match_key(profile: &TerminalProfile) -> (ProfileSource, String) {
    let key = profile
        .external_ref
        .as_ref()
        .and_then(|r| r.guid.clone())
        .unwrap_or_else(|| profile.name.clone());
    (profile.source, key)
}

/// Build an import preview by diffing the source's profiles against the existing
/// Cognia profiles. No mutation occurs.
pub fn preview_import(source_id: &str, existing: &[TerminalProfile]) -> CogniaResult<SyncPreview> {
    let source = find_source(source_id).ok_or_else(|| {
        crate::error::CogniaError::Config(format!("Unknown sync source: {source_id}"))
    })?;
    let path = resolve_path(source.as_ref());
    let mut preview = SyncPreview {
        source_id: source_id.to_string(),
        config_path: path.as_ref().map(|p| p.display().to_string()),
        to_add: Vec::new(),
        to_update: Vec::new(),
        conflicts: Vec::new(),
    };

    let Some(path) = path else {
        return Ok(preview);
    };

    let imported = source.read_profiles(&path)?;

    for item in imported {
        let incoming = &item.profile;
        let (src, key) = match_key(incoming);
        // A linked existing profile shares source + match key.
        let linked = existing.iter().find(|e| match_key(e) == (src, key.clone()));
        let guid = incoming.external_ref.as_ref().and_then(|r| r.guid.clone());

        if let Some(existing_profile) = linked {
            let entry = SyncPreviewEntry {
                name: incoming.name.clone(),
                guid,
                kind: SyncEntryKind::Update,
                target_profile_id: Some(existing_profile.id.clone()),
                source: incoming.source,
                summary: format!(
                    "Update '{}' (shell {}, {} args)",
                    incoming.name,
                    incoming.shell_id,
                    incoming.args.len()
                ),
            };
            preview.to_update.push(entry);
        } else if let Some(name_clash) = existing
            .iter()
            .find(|e| e.name.eq_ignore_ascii_case(&incoming.name) && e.source != incoming.source)
        {
            // Same display name but a different (e.g. Cognia-native) origin.
            preview.conflicts.push(SyncPreviewEntry {
                name: incoming.name.clone(),
                guid,
                kind: SyncEntryKind::Conflict,
                target_profile_id: Some(name_clash.id.clone()),
                source: incoming.source,
                summary: format!(
                    "Name '{}' already exists from a different source",
                    incoming.name
                ),
            });
        } else {
            preview.to_add.push(SyncPreviewEntry {
                name: incoming.name.clone(),
                guid,
                kind: SyncEntryKind::Add,
                target_profile_id: None,
                source: incoming.source,
                summary: format!("Add '{}' (shell {})", incoming.name, incoming.shell_id),
            });
        }
    }

    Ok(preview)
}

/// Read and map all profiles from a source (used by apply-import to resolve the
/// selected names/guids to concrete profiles).
pub fn read_source_profiles(source_id: &str) -> CogniaResult<Vec<ImportedProfile>> {
    let source = find_source(source_id).ok_or_else(|| {
        crate::error::CogniaError::Config(format!("Unknown sync source: {source_id}"))
    })?;
    match resolve_path(source.as_ref()) {
        Some(path) => source.read_profiles(&path),
        None => Ok(Vec::new()),
    }
}

/// Write the given profiles back to the source's config file.
pub fn export_profiles(
    source_id: &str,
    profiles: &[TerminalProfile],
) -> CogniaResult<SyncWriteResult> {
    let source = find_source(source_id).ok_or_else(|| {
        crate::error::CogniaError::Config(format!("Unknown sync source: {source_id}"))
    })?;
    let path = resolve_path(source.as_ref()).ok_or_else(|| {
        crate::error::CogniaError::Config(format!(
            "{} settings file not found",
            source.display_name()
        ))
    })?;
    source.write_profiles(&path, profiles)
}

/// Strip `//` and `/* */` comments and trailing commas from JSONC so `serde_json`
/// can parse Windows Terminal / VS Code settings files. String contents (and
/// escapes within them) are preserved verbatim.
pub fn strip_jsonc(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    let mut in_string = false;
    let mut escaped = false;

    while i < bytes.len() {
        let c = bytes[i] as char;

        if in_string {
            out.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_string = false;
            }
            i += 1;
            continue;
        }

        // Line comment
        if c == '/' && i + 1 < bytes.len() && bytes[i + 1] as char == '/' {
            i += 2;
            while i < bytes.len() && bytes[i] as char != '\n' {
                i += 1;
            }
            continue;
        }
        // Block comment
        if c == '/' && i + 1 < bytes.len() && bytes[i + 1] as char == '*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] as char == '*' && bytes[i + 1] as char == '/') {
                i += 1;
            }
            i += 2;
            continue;
        }
        if c == '"' {
            in_string = true;
            out.push(c);
            i += 1;
            continue;
        }
        out.push(c);
        i += 1;
    }

    remove_trailing_commas(&out)
}

/// Remove trailing commas before `}` or `]` (ignoring those inside strings).
fn remove_trailing_commas(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out: Vec<char> = Vec::with_capacity(input.len());
    let mut in_string = false;
    let mut escaped = false;

    for &b in bytes {
        let c = b as char;
        if in_string {
            out.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_string = false;
            }
            continue;
        }
        if c == '"' {
            in_string = true;
            out.push(c);
            continue;
        }
        if c == '}' || c == ']' {
            // Walk back over whitespace to find a trailing comma.
            let mut j = out.len();
            while j > 0 && out[j - 1].is_whitespace() {
                j -= 1;
            }
            if j > 0 && out[j - 1] == ',' {
                out.remove(j - 1);
            }
        }
        out.push(c);
    }

    out.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strip_jsonc_removes_line_and_block_comments() {
        let input = r#"{
  // a line comment
  "a": 1, /* inline */
  "b": "http://not-a-comment", // trailing
  /* block
     comment */
  "c": 2
}"#;
        let stripped = strip_jsonc(input);
        let value: serde_json::Value = serde_json::from_str(&stripped).unwrap();
        assert_eq!(value["a"], 1);
        assert_eq!(value["b"], "http://not-a-comment");
        assert_eq!(value["c"], 2);
    }

    #[test]
    fn strip_jsonc_removes_trailing_commas() {
        let input = r#"{ "list": [1, 2, 3,], "obj": { "x": 1, }, }"#;
        let stripped = strip_jsonc(input);
        let value: serde_json::Value = serde_json::from_str(&stripped).unwrap();
        assert_eq!(value["list"][2], 3);
        assert_eq!(value["obj"]["x"], 1);
    }

    #[test]
    fn strip_jsonc_preserves_slashes_in_strings() {
        let input = r#"{ "path": "C:\\Users\\x", "url": "a//b/*c*/" }"#;
        let stripped = strip_jsonc(input);
        let value: serde_json::Value = serde_json::from_str(&stripped).unwrap();
        assert_eq!(value["url"], "a//b/*c*/");
        assert_eq!(value["path"], "C:\\Users\\x");
    }

    #[test]
    fn list_sources_returns_both_adapters() {
        let sources = list_sources();
        assert_eq!(sources.len(), 2);
        assert!(sources.iter().any(|s| s.id == "windows-terminal"));
        assert!(sources.iter().any(|s| s.id == "vscode"));
    }
}
