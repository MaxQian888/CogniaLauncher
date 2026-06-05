//! Format-preserving pin write-back.
//!
//! Writes a new version into the file that produced a detection pin, keeping
//! every byte the user wrote intact except the version value itself:
//!
//! - `PlainVersion` (.nvmrc, .python-version, rust-toolchain, runtime.txt...):
//!   replaces the first non-empty non-comment line, preserving newline style.
//! - `KeyValueLine` (.tool-versions, .sdkmanrc): rewrites only the value token
//!   of the matching tool line; other lines stay byte-for-byte identical.
//! - `Toml` (pyproject.toml, Cargo.toml, rust-toolchain.toml, mise.toml,
//!   uv.toml, Pipfile, Project.toml): edits via `toml_edit`, preserving
//!   comments, ordering and whitespace.
//! - `Json` (package.json, global.json, composer.json, .fvmrc): minimal-diff
//!   string surgery on the raw text (serde_json would reorder keys), with a
//!   mandatory re-parse validation; missing fields are inserted additively.
//! - `GoMod` (go.mod): line-level edit of the `go` / `toolchain` directive.
//!
//! Pin values keep the precision of the previous spec (mise `--bump`
//! semantics): `"20"` bumped to `22.2.0` writes `"22"`, `">=3.10"` upgraded to
//! `3.13.2` writes `">=3.13"`. Floating aliases (`lts`, `latest`, `stable`)
//! are left untouched — they already track the new version.
//!
//! `source_to_pin_target` maps detection source labels (see
//! `project_env_detect::default_detection_sources`) to write targets so
//! detection and write-back can never drift apart.

use crate::error::{CogniaError, CogniaResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PinFileKind {
    PlainVersion,
    KeyValueLine,
    Toml,
    Json,
    GoMod,
}

/// A concrete write target derived from a detection source label.
#[derive(Debug, Clone)]
pub struct PinTarget {
    /// Candidate file names, priority order; the first existing one is edited
    /// and the first entry is used when creating a new file.
    pub file_candidates: &'static [&'static str],
    pub kind: PinFileKind,
    /// Toml/Json: nested key path. GoMod: directive name. KeyValueLine: accepted
    /// tool keys (first one is the canonical key used when appending).
    pub field_path: &'static [&'static str],
    /// KeyValueLine separator (`' '` for .tool-versions, `'='` for .sdkmanrc).
    pub separator: char,
    /// Literal prefix glued to the value (`python-` for runtime.txt,
    /// `go` for the go.mod toolchain directive).
    pub value_prefix: &'static str,
}

/// Map a detection source label to its write target. Returns `None` for
/// sources we cannot write back safely in a format-preserving way (YAML,
/// XML/Gradle build scripts, language-standard settings, etc).
pub fn source_to_pin_target(env_type: &str, source: &str) -> Option<PinTarget> {
    // Cross-environment sources first.
    match source {
        ".tool-versions" => {
            let keys: &'static [&'static str] = match env_type {
                "node" => &["nodejs", "node"],
                "go" => &["golang", "go"],
                _ => tool_versions_key(env_type)?,
            };
            return Some(PinTarget {
                file_candidates: &[".tool-versions"],
                kind: PinFileKind::KeyValueLine,
                field_path: keys,
                separator: ' ',
                value_prefix: "",
            });
        }
        "mise.toml" => {
            let key = mise_tool_key(env_type)?;
            return Some(PinTarget {
                // Detection probes `.mise.toml` first, then `mise.toml`.
                file_candidates: &[".mise.toml", "mise.toml"],
                kind: PinFileKind::Toml,
                field_path: key,
                separator: ' ',
                value_prefix: "",
            });
        }
        ".sdkmanrc" => {
            let key: &'static [&'static str] = match env_type {
                "java" => &["java"],
                "kotlin" => &["kotlin"],
                "scala" => &["scala"],
                "groovy" => &["groovy"],
                "gradle" => &["gradle"],
                "maven" => &["maven"],
                _ => return None,
            };
            return Some(PinTarget {
                file_candidates: &[".sdkmanrc"],
                kind: PinFileKind::KeyValueLine,
                field_path: key,
                separator: '=',
                value_prefix: "",
            });
        }
        _ => {}
    }

    let target = match (env_type, source) {
        // --- node ---
        ("node", ".nvmrc") => plain_target(&[".nvmrc"]),
        ("node", ".node-version") => plain_target(&[".node-version"]),
        ("node", "package.json (volta.node)") => json_target(&["package.json"], &["volta", "node"]),
        ("node", "package.json (engines.node)") => {
            json_target(&["package.json"], &["engines", "node"])
        }
        // --- python ---
        ("python", ".python-version") => plain_target(&[".python-version"]),
        ("python", "pyproject.toml (project.requires-python)") => {
            toml_target(&["pyproject.toml"], &["project", "requires-python"])
        }
        ("python", "pyproject.toml (tool.poetry.dependencies.python)") => toml_target(
            &["pyproject.toml"],
            &["tool", "poetry", "dependencies", "python"],
        ),
        ("python", "uv.toml (requires-python)") => toml_target(&["uv.toml"], &["requires-python"]),
        ("python", "Pipfile (requires.python_version)") | ("python", "Pipfile") => {
            toml_target(&["Pipfile"], &["requires", "python_version"])
        }
        ("python", "runtime.txt") => PinTarget {
            file_candidates: &["runtime.txt"],
            kind: PinFileKind::PlainVersion,
            field_path: &[],
            separator: ' ',
            value_prefix: "python-",
        },
        // --- go ---
        ("go", ".go-version") => plain_target(&[".go-version"]),
        ("go", "go.mod (go)") => PinTarget {
            file_candidates: &["go.mod"],
            kind: PinFileKind::GoMod,
            field_path: &["go"],
            separator: ' ',
            value_prefix: "",
        },
        ("go", "go.mod (toolchain)") => PinTarget {
            file_candidates: &["go.mod"],
            kind: PinFileKind::GoMod,
            field_path: &["toolchain"],
            separator: ' ',
            value_prefix: "go",
        },
        // --- rust ---
        ("rust", "rust-toolchain") => plain_target(&["rust-toolchain"]),
        ("rust", "rust-toolchain.toml") => {
            toml_target(&["rust-toolchain.toml"], &["toolchain", "channel"])
        }
        ("rust", "Cargo.toml (rust-version)") => {
            toml_target(&["Cargo.toml"], &["package", "rust-version"])
        }
        // --- ruby ---
        ("ruby", ".ruby-version") => plain_target(&[".ruby-version"]),
        // --- java/kotlin/scala ---
        ("java", ".java-version") => plain_target(&[".java-version"]),
        ("kotlin", ".kotlin-version") => plain_target(&[".kotlin-version"]),
        ("scala", ".scala-version") => plain_target(&[".scala-version"]),
        // --- php ---
        ("php", ".php-version") => plain_target(&[".php-version"]),
        ("php", "composer.json (require.php)") => {
            json_target(&["composer.json"], &["require", "php"])
        }
        // --- dotnet ---
        ("dotnet", "global.json (sdk.version)") => {
            json_target(&["global.json"], &["sdk", "version"])
        }
        // --- deno / bun ---
        ("deno", ".deno-version") => plain_target(&[".deno-version"]),
        ("deno", ".dvmrc") => plain_target(&[".dvmrc"]),
        ("bun", ".bun-version") => plain_target(&[".bun-version"]),
        ("bun", "package.json (engines.bun)") => {
            json_target(&["package.json"], &["engines", "bun"])
        }
        // --- zig / dart / lua ---
        ("zig", ".zig-version") => plain_target(&[".zig-version"]),
        ("dart", ".fvmrc") => json_target(&[".fvmrc"], &["flutter"]),
        ("dart", ".dart-version") => plain_target(&[".dart-version"]),
        ("lua", ".lua-version") => plain_target(&[".lua-version"]),
        // --- other plain version files ---
        ("elixir", ".elixir-version") => plain_target(&[".elixir-version"]),
        ("erlang", ".erlang-version") => plain_target(&[".erlang-version"]),
        ("swift", ".swift-version") => plain_target(&[".swift-version"]),
        ("julia", ".julia-version") => plain_target(&[".julia-version"]),
        ("julia", "Project.toml (compat.julia)") => {
            toml_target(&["Project.toml"], &["compat", "julia"])
        }
        ("perl", ".perl-version") => plain_target(&[".perl-version"]),
        ("r", ".Rversion") => plain_target(&[".Rversion"]),
        ("crystal", ".crystal-version") => plain_target(&[".crystal-version"]),
        ("nim", ".nim-version") => plain_target(&[".nim-version"]),
        ("ocaml", ".ocaml-version") => plain_target(&[".ocaml-version"]),
        _ => return None,
    };
    Some(target)
}

fn plain_target(files: &'static [&'static str]) -> PinTarget {
    PinTarget {
        file_candidates: files,
        kind: PinFileKind::PlainVersion,
        field_path: &[],
        separator: ' ',
        value_prefix: "",
    }
}

fn toml_target(files: &'static [&'static str], path: &'static [&'static str]) -> PinTarget {
    PinTarget {
        file_candidates: files,
        kind: PinFileKind::Toml,
        field_path: path,
        separator: ' ',
        value_prefix: "",
    }
}

fn json_target(files: &'static [&'static str], path: &'static [&'static str]) -> PinTarget {
    PinTarget {
        file_candidates: files,
        kind: PinFileKind::Json,
        field_path: path,
        separator: ' ',
        value_prefix: "",
    }
}

/// `.tool-versions` tool key per env type (asdf plugin naming).
fn tool_versions_key(env_type: &str) -> Option<&'static [&'static str]> {
    Some(match env_type {
        "python" => &["python"],
        "rust" => &["rust"],
        "ruby" => &["ruby"],
        "java" => &["java"],
        "kotlin" => &["kotlin"],
        "scala" => &["scala"],
        "php" => &["php"],
        "dotnet" => &["dotnet", "dotnet-core"],
        "deno" => &["deno"],
        "bun" => &["bun"],
        "zig" => &["zig"],
        "dart" => &["dart", "flutter"],
        "lua" => &["lua"],
        "groovy" => &["groovy"],
        "elixir" => &["elixir"],
        "erlang" => &["erlang"],
        "swift" => &["swift"],
        "julia" => &["julia"],
        "perl" => &["perl"],
        "r" => &["r"],
        "haskell" => &["haskell", "ghc"],
        "clojure" => &["clojure"],
        "crystal" => &["crystal"],
        "nim" => &["nim"],
        "ocaml" => &["ocaml"],
        "fortran" => &["fortran"],
        "c" | "cpp" | "typescript" => return None,
        _ => return None,
    })
}

/// `[tools]` key path in mise.toml per env type.
fn mise_tool_key(env_type: &str) -> Option<&'static [&'static str]> {
    Some(match env_type {
        "node" => &["tools", "node"],
        "python" => &["tools", "python"],
        "go" => &["tools", "go"],
        "rust" => &["tools", "rust"],
        "ruby" => &["tools", "ruby"],
        "java" => &["tools", "java"],
        "kotlin" => &["tools", "kotlin"],
        "scala" => &["tools", "scala"],
        "php" => &["tools", "php"],
        "dotnet" => &["tools", "dotnet"],
        "deno" => &["tools", "deno"],
        "bun" => &["tools", "bun"],
        "zig" => &["tools", "zig"],
        "dart" => &["tools", "dart"],
        "lua" => &["tools", "lua"],
        "groovy" => &["tools", "groovy"],
        "elixir" => &["tools", "elixir"],
        "erlang" => &["tools", "erlang"],
        "swift" => &["tools", "swift"],
        "julia" => &["tools", "julia"],
        "perl" => &["tools", "perl"],
        "r" => &["tools", "r"],
        "haskell" => &["tools", "haskell"],
        "clojure" => &["tools", "clojure"],
        "crystal" => &["tools", "crystal"],
        "nim" => &["tools", "nim"],
        "ocaml" => &["tools", "ocaml"],
        "fortran" => &["tools", "fortran"],
        _ => return None,
    })
}

/// Request to write a pin (command payload).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PinWriteRequest {
    pub env_type: String,
    /// Detection source label (e.g. `.nvmrc`, `package.json (volta.node)`).
    pub source: String,
    /// Project directory that owns the pin file.
    pub project_dir: String,
    /// Explicit file path (from detection `source_path`); overrides candidate
    /// resolution against `project_dir`.
    pub file_path: Option<String>,
    pub new_version: String,
}

/// Field-level + full-content diff of a pin write.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PinDiff {
    pub path: String,
    pub source: String,
    /// Dotted field path for structured files (`volta.node`), None for plain.
    pub field: Option<String>,
    pub old_value: Option<String>,
    pub new_value: String,
    pub old_content: String,
    pub new_content: String,
    pub created: bool,
    /// True when the file content is unchanged (e.g. floating alias pins).
    pub unchanged: bool,
}

/// Resolve the file to edit: explicit detection path wins, then the first
/// existing candidate, then the first candidate (for creation).
pub fn resolve_target_path(
    project_dir: &Path,
    target: &PinTarget,
    explicit: Option<&Path>,
) -> PathBuf {
    if let Some(path) = explicit {
        return path.to_path_buf();
    }
    for candidate in target.file_candidates {
        let path = project_dir.join(candidate);
        if path.is_file() {
            return path;
        }
    }
    project_dir.join(target.file_candidates[0])
}

/// Preview a pin write without touching the filesystem (beyond reading).
pub async fn preview_pin_update(request: &PinWriteRequest) -> CogniaResult<PinDiff> {
    let (target, path, old_content) = load_target(request).await?;
    render_pin_update(
        &target,
        &request.source,
        &path,
        old_content.as_deref(),
        &request.new_version,
    )
}

/// Apply a pin write atomically. Renders first (pure), validates, then writes.
pub async fn apply_pin_update(request: &PinWriteRequest) -> CogniaResult<PinDiff> {
    let diff = preview_pin_update(request).await?;
    if !diff.unchanged {
        crate::platform::fs::write_file_atomic(Path::new(&diff.path), diff.new_content.as_bytes())
            .await
            .map_err(|e| CogniaError::Io(std::io::Error::other(e.to_string())))?;
    }
    Ok(diff)
}

async fn load_target(
    request: &PinWriteRequest,
) -> CogniaResult<(PinTarget, PathBuf, Option<String>)> {
    let target = source_to_pin_target(&request.env_type, &request.source).ok_or_else(|| {
        CogniaError::Provider(format!(
            "Source '{}' does not support write-back for '{}'",
            request.source, request.env_type
        ))
    })?;
    let path = resolve_target_path(
        Path::new(&request.project_dir),
        &target,
        request.file_path.as_deref().map(Path::new),
    );
    let old_content = if path.is_file() {
        Some(
            crate::platform::fs::read_file_string(&path)
                .await
                .map_err(|e| CogniaError::Io(std::io::Error::other(e.to_string())))?,
        )
    } else {
        None
    };
    Ok((target, path, old_content))
}

/// Pure rendering: compute the new file content for a pin write.
pub fn render_pin_update(
    target: &PinTarget,
    source: &str,
    path: &Path,
    old_content: Option<&str>,
    new_version: &str,
) -> CogniaResult<PinDiff> {
    let created = old_content.is_none();
    let old = old_content.unwrap_or("");
    let (new_content, field, old_value, written_value) = match target.kind {
        PinFileKind::PlainVersion => render_plain(target, old, created, new_version)?,
        PinFileKind::KeyValueLine => render_key_value(target, old, created, new_version)?,
        PinFileKind::Toml => render_toml(target, old, new_version)?,
        PinFileKind::Json => render_json(target, old, created, new_version)?,
        PinFileKind::GoMod => render_go_mod(target, old, created, new_version)?,
    };
    let unchanged = !created && new_content == old;
    Ok(PinDiff {
        path: path.to_string_lossy().to_string(),
        source: source.to_string(),
        field,
        old_value,
        new_value: written_value,
        old_content: old.to_string(),
        new_content,
        created,
        unchanged,
    })
}

/// Preserve the precision/operator shape of the previous pin value
/// (mise `--bump` semantics):
/// - floating aliases (`lts`, `latest`, `stable`, `lts-*`) stay untouched
/// - an operator prefix (`>=`, `^`, `~`, `==`) is kept, with the version part
///   trimmed to the old precision
/// - a bare partial version keeps its segment count (`"20"` -> `"22"`)
/// - anything else gets the new version verbatim
pub fn format_pin_value(old_value: Option<&str>, new_version: &str) -> String {
    let Some(old) = old_value.map(str::trim).filter(|s| !s.is_empty()) else {
        return new_version.to_string();
    };

    let lower = old.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "lts" | "latest" | "stable" | "newest" | "current"
    ) || lower.starts_with("lts-")
        || lower.starts_with("lts/")
    {
        return old.to_string();
    }

    // Operator prefix: keep it, trim the new version to the old precision.
    const OPS: &[&str] = &[">=", "<=", "==", "^", "~", ">", "<", "="];
    for op in OPS {
        if let Some(rest) = old.strip_prefix(op) {
            let rest = rest.trim();
            let precision = numeric_precision(rest);
            if precision > 0 {
                return format!("{}{}", op, trim_precision(new_version, precision));
            }
            return format!("{}{}", op, new_version);
        }
    }

    // Bare numeric partial version: keep segment count.
    let precision = numeric_precision(old);
    if precision > 0 && old.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return trim_precision(new_version, precision);
    }

    new_version.to_string()
}

/// Count numeric dot-segments at the start of a value (`"3.10"` -> 2).
fn numeric_precision(value: &str) -> usize {
    let trimmed = value.trim().trim_start_matches('v');
    let mut count = 0;
    for part in trimmed.split('.') {
        if part.is_empty() || !part.chars().all(|c| c.is_ascii_digit()) {
            break;
        }
        count += 1;
    }
    count
}

/// Trim a version string to N numeric dot-segments (`22.2.0`, 1 -> `22`).
fn trim_precision(version: &str, precision: usize) -> String {
    let normalized = version.trim().trim_start_matches('v');
    let segments: Vec<&str> = normalized.split('.').collect();
    let numeric_count = segments
        .iter()
        .take_while(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()))
        .count();
    if numeric_count == 0 || precision >= numeric_count {
        return normalized.to_string();
    }
    segments[..precision].join(".")
}

// --- Newline helpers -------------------------------------------------------

fn line_ending(content: &str) -> &'static str {
    if content.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    }
}

fn has_trailing_newline(content: &str) -> bool {
    content.ends_with('\n')
}

// --- PlainVersion ----------------------------------------------------------

type Rendered = (String, Option<String>, Option<String>, String);

fn render_plain(
    target: &PinTarget,
    old: &str,
    created: bool,
    new_version: &str,
) -> CogniaResult<Rendered> {
    if created {
        let value = format!("{}{}", target.value_prefix, new_version);
        return Ok((format!("{}\n", value), None, None, new_version.to_string()));
    }

    // Locate the first non-empty non-comment line and replace exactly its span.
    let mut offset = 0usize;
    for line in old.split_inclusive('\n') {
        let bare = line.trim_end_matches(['\n', '\r']);
        let trimmed = bare.trim();
        if !trimmed.is_empty() && !trimmed.starts_with('#') {
            // Span of the trimmed value within the line.
            let leading = bare.len() - bare.trim_start().len();
            let start = offset + leading;
            let end = start + trimmed.len();
            let old_value_raw = trimmed.strip_prefix(target.value_prefix).unwrap_or(trimmed);
            let formatted = format_pin_value(Some(old_value_raw), new_version);
            let replacement = format!("{}{}", target.value_prefix, formatted);
            let mut new_content = String::with_capacity(old.len());
            new_content.push_str(&old[..start]);
            new_content.push_str(&replacement);
            new_content.push_str(&old[end..]);
            return Ok((
                new_content,
                None,
                Some(old_value_raw.to_string()),
                formatted,
            ));
        }
        offset += line.len();
    }

    // File exists but has no version line: append one.
    let eol = line_ending(old);
    let mut new_content = old.to_string();
    if !old.is_empty() && !has_trailing_newline(old) {
        new_content.push_str(eol);
    }
    new_content.push_str(target.value_prefix);
    new_content.push_str(new_version);
    new_content.push_str(eol);
    Ok((new_content, None, None, new_version.to_string()))
}

// --- KeyValueLine (.tool-versions, .sdkmanrc) ------------------------------

fn render_key_value(
    target: &PinTarget,
    old: &str,
    created: bool,
    new_version: &str,
) -> CogniaResult<Rendered> {
    let canonical_key = target.field_path.first().copied().unwrap_or_default();
    let sep_str = if target.separator == '=' { "=" } else { " " };

    if created {
        let line = format!("{}{}{}\n", canonical_key, sep_str, new_version);
        return Ok((
            line,
            Some(canonical_key.to_string()),
            None,
            new_version.to_string(),
        ));
    }

    let mut offset = 0usize;
    for line in old.split_inclusive('\n') {
        let bare = line.trim_end_matches(['\n', '\r']);
        // Only inspect the pre-comment part, but keep the comment bytes.
        let code_len = bare.find('#').unwrap_or(bare.len());
        let code = &bare[..code_len];
        let trimmed = code.trim();
        if trimmed.is_empty() {
            offset += line.len();
            continue;
        }

        let (key, value_region_start_in_code) = if target.separator == '=' {
            match code.split_once('=') {
                Some((k, _)) => (k.trim(), code.find('=').map(|i| i + 1).unwrap_or(0)),
                None => {
                    offset += line.len();
                    continue;
                }
            }
        } else {
            let key = trimmed.split_whitespace().next().unwrap_or("");
            let key_start = code.find(key).unwrap_or(0);
            (key, key_start + key.len())
        };

        if !target.field_path.contains(&key) {
            offset += line.len();
            continue;
        }

        // Value token: first non-whitespace run within the value region.
        let value_region = &code[value_region_start_in_code..];
        let value_lead = value_region.len() - value_region.trim_start().len();
        let value_token: &str = value_region.split_whitespace().next().unwrap_or("");
        if value_token.is_empty() {
            offset += line.len();
            continue;
        }
        let value_start = offset + value_region_start_in_code + value_lead;
        let value_end = value_start + value_token.len();

        let formatted = format_pin_value(Some(value_token), new_version);
        let mut new_content = String::with_capacity(old.len());
        new_content.push_str(&old[..value_start]);
        new_content.push_str(&formatted);
        new_content.push_str(&old[value_end..]);
        return Ok((
            new_content,
            Some(key.to_string()),
            Some(value_token.to_string()),
            formatted,
        ));
    }

    // Key not present: append a canonical line.
    let eol = line_ending(old);
    let mut new_content = old.to_string();
    if !old.is_empty() && !has_trailing_newline(old) {
        new_content.push_str(eol);
    }
    new_content.push_str(canonical_key);
    new_content.push_str(sep_str);
    new_content.push_str(new_version);
    new_content.push_str(eol);
    Ok((
        new_content,
        Some(canonical_key.to_string()),
        None,
        new_version.to_string(),
    ))
}

// --- Toml (toml_edit) ------------------------------------------------------

fn render_toml(target: &PinTarget, old: &str, new_version: &str) -> CogniaResult<Rendered> {
    let mut doc: toml_edit::DocumentMut = old
        .parse()
        .map_err(|e| CogniaError::Parse(format!("Invalid TOML: {}", e)))?;

    let field = target.field_path.join(".");

    // Walk to the parent item, creating implicit tables as needed.
    let mut item: &mut toml_edit::Item = doc.as_item_mut();
    for segment in &target.field_path[..target.field_path.len() - 1] {
        if item.get(segment).is_none() {
            let mut table = toml_edit::Table::new();
            table.set_implicit(true);
            item[segment] = toml_edit::Item::Table(table);
        }
        item = &mut item[segment];
    }
    let leaf_key = target.field_path[target.field_path.len() - 1];

    let existing = item.get(leaf_key);
    let old_value = existing.and_then(extract_toml_string);
    let formatted = format_pin_value(old_value.as_deref(), new_version);

    match existing {
        // mise `node = { version = "20" }` form: update the inner field.
        Some(toml_edit::Item::Value(toml_edit::Value::InlineTable(_))) => {
            if let Some(toml_edit::Value::InlineTable(inline)) = item[leaf_key].as_value_mut() {
                inline.insert("version", toml_edit::Value::from(formatted.as_str()));
            }
        }
        // mise `node = ["20", "18"]` form: replace the first element.
        Some(toml_edit::Item::Value(toml_edit::Value::Array(_))) => {
            if let Some(toml_edit::Value::Array(array)) = item[leaf_key].as_value_mut() {
                if array.is_empty() {
                    array.push(formatted.as_str());
                } else {
                    array.replace(0, formatted.as_str());
                }
            }
        }
        _ => {
            // Plain string (or absent): set/overwrite, preserving decor when
            // replacing an existing value.
            if let Some(value) = item[leaf_key].as_value_mut() {
                let decor = value.decor().clone();
                let mut new_value = toml_edit::Value::from(formatted.as_str());
                *new_value.decor_mut() = decor;
                *value = new_value;
            } else {
                item[leaf_key] = toml_edit::value(formatted.as_str());
            }
        }
    }

    Ok((doc.to_string(), Some(field), old_value, formatted))
}

fn extract_toml_string(item: &toml_edit::Item) -> Option<String> {
    match item {
        toml_edit::Item::Value(toml_edit::Value::String(s)) => Some(s.value().trim().to_string()),
        toml_edit::Item::Value(toml_edit::Value::InlineTable(table)) => table
            .get("version")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string()),
        toml_edit::Item::Value(toml_edit::Value::Array(array)) => array
            .iter()
            .next()
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string()),
        _ => None,
    }
}

// --- Json (minimal-diff string surgery) ------------------------------------

fn render_json(
    target: &PinTarget,
    old: &str,
    created: bool,
    new_version: &str,
) -> CogniaResult<Rendered> {
    let field = target.field_path.join(".");

    if created {
        // Build a fresh minimal document.
        let mut value = serde_json::Value::String(new_version.to_string());
        for segment in target.field_path.iter().rev() {
            let mut object = serde_json::Map::new();
            object.insert(segment.to_string(), value);
            value = serde_json::Value::Object(object);
        }
        let content = format!(
            "{}\n",
            serde_json::to_string_pretty(&value).unwrap_or_default()
        );
        return Ok((content, Some(field), None, new_version.to_string()));
    }

    let parsed: serde_json::Value = serde_json::from_str(old)
        .map_err(|e| CogniaError::Parse(format!("Invalid JSON: {}", e)))?;

    // Current value (if the path exists).
    let mut cursor = &parsed;
    let mut exists = true;
    for segment in target.field_path {
        match cursor.get(*segment) {
            Some(next) => cursor = next,
            None => {
                exists = false;
                break;
            }
        }
    }
    let old_value = if exists {
        cursor.as_str().map(|s| s.to_string())
    } else {
        None
    };
    let formatted = format_pin_value(old_value.as_deref(), new_version);

    let new_content = if exists && old_value.is_some() {
        // Replace just the value span in the raw text.
        let span = locate_json_string_span(old, target.field_path).ok_or_else(|| {
            CogniaError::Parse(format!("Could not locate JSON field '{}'", field))
        })?;
        let mut content = String::with_capacity(old.len());
        content.push_str(&old[..span.0]);
        content.push_str(&escape_json_string(&formatted));
        content.push_str(&old[span.1..]);
        content
    } else {
        // Additive insertion along the deepest existing ancestor.
        insert_json_field(old, &parsed, target.field_path, &formatted)?
    };

    // Mandatory validation: result must re-parse and contain the new value.
    let validated: serde_json::Value = serde_json::from_str(&new_content)
        .map_err(|e| CogniaError::Parse(format!("Pin write produced invalid JSON: {}", e)))?;
    let mut check = &validated;
    for segment in target.field_path {
        check = check.get(*segment).ok_or_else(|| {
            CogniaError::Parse(format!("Pin write failed to set JSON field '{}'", field))
        })?;
    }
    if check.as_str() != Some(formatted.as_str()) {
        return Err(CogniaError::Parse(format!(
            "Pin write verification failed for JSON field '{}'",
            field
        )));
    }

    Ok((new_content, Some(field), old_value, formatted))
}

fn escape_json_string(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| format!("\"{}\"", value))
}

/// Locate the byte span (including quotes) of the string value at `path`
/// inside raw JSON text. A tiny recursive-descent scanner that tracks the
/// current object key path; arrays are traversed but never indexed into.
fn locate_json_string_span(raw: &str, path: &[&str]) -> Option<(usize, usize)> {
    struct Scanner<'a> {
        bytes: &'a [u8],
        pos: usize,
    }

    impl<'a> Scanner<'a> {
        fn skip_ws(&mut self) {
            while self.pos < self.bytes.len()
                && matches!(self.bytes[self.pos], b' ' | b'\t' | b'\r' | b'\n')
            {
                self.pos += 1;
            }
        }

        /// Parse a JSON string starting at `pos` (must be `"`); returns the
        /// span including quotes and the decoded value.
        fn parse_string(&mut self) -> Option<(usize, usize, String)> {
            if self.bytes.get(self.pos) != Some(&b'"') {
                return None;
            }
            let start = self.pos;
            self.pos += 1;
            let mut value = String::new();
            while self.pos < self.bytes.len() {
                match self.bytes[self.pos] {
                    b'"' => {
                        self.pos += 1;
                        return Some((start, self.pos, value));
                    }
                    b'\\' => {
                        // Keep escapes opaque; we only need key equality for
                        // plain ASCII keys, and value spans don't need decoding.
                        if self.pos + 1 < self.bytes.len() {
                            value.push(self.bytes[self.pos + 1] as char);
                            self.pos += 2;
                        } else {
                            return None;
                        }
                    }
                    b => {
                        value.push(b as char);
                        self.pos += 1;
                    }
                }
            }
            None
        }

        /// Skip any JSON value; returns the matched span when `target` names
        /// a string value to capture.
        fn scan_value(&mut self, path: &[&str]) -> Option<(usize, usize)> {
            self.skip_ws();
            match self.bytes.get(self.pos)? {
                b'{' => self.scan_object(path),
                b'[' => {
                    self.pos += 1;
                    loop {
                        self.skip_ws();
                        match self.bytes.get(self.pos)? {
                            b']' => {
                                self.pos += 1;
                                return None;
                            }
                            b',' => {
                                self.pos += 1;
                            }
                            _ => {
                                // Array elements can never match an object path.
                                self.scan_value(&[]);
                            }
                        }
                    }
                }
                b'"' => {
                    let (start, end, _) = self.parse_string()?;
                    if path.is_empty() {
                        // Caller decides whether this span is the target.
                        let _ = (start, end);
                    }
                    None
                }
                _ => {
                    // Number / bool / null: skip until delimiter.
                    while self.pos < self.bytes.len()
                        && !matches!(self.bytes[self.pos], b',' | b'}' | b']')
                    {
                        self.pos += 1;
                    }
                    None
                }
            }
        }

        fn scan_object(&mut self, path: &[&str]) -> Option<(usize, usize)> {
            // pos at '{'
            self.pos += 1;
            loop {
                self.skip_ws();
                match self.bytes.get(self.pos)? {
                    b'}' => {
                        self.pos += 1;
                        return None;
                    }
                    b',' => {
                        self.pos += 1;
                    }
                    b'"' => {
                        let (_, _, key) = self.parse_string()?;
                        self.skip_ws();
                        if self.bytes.get(self.pos) != Some(&b':') {
                            return None;
                        }
                        self.pos += 1;
                        self.skip_ws();

                        let is_target_key = path.first().is_some_and(|p| *p == key);
                        if is_target_key && path.len() == 1 {
                            // The value must be a string: capture its span.
                            return self.parse_string().map(|(s, e, _)| (s, e)).or_else(|| {
                                // Not a string: skip it and keep scanning.
                                self.scan_value(&[]);
                                None
                            });
                        }
                        if is_target_key {
                            if self.bytes.get(self.pos) == Some(&b'{') {
                                if let Some(span) = self.scan_object(&path[1..]) {
                                    return Some(span);
                                }
                            } else {
                                self.scan_value(&[]);
                            }
                        } else {
                            self.scan_value(&[]);
                        }
                    }
                    _ => return None,
                }
            }
        }
    }

    let mut scanner = Scanner {
        bytes: raw.as_bytes(),
        pos: 0,
    };
    scanner.skip_ws();
    if scanner.bytes.get(scanner.pos) == Some(&b'{') {
        scanner.scan_object(path)
    } else {
        None
    }
}

/// Insert a missing field along the deepest existing ancestor object,
/// preserving the rest of the document byte-for-byte.
fn insert_json_field(
    raw: &str,
    parsed: &serde_json::Value,
    path: &[&str],
    value: &str,
) -> CogniaResult<String> {
    // Find the deepest existing ancestor.
    let mut existing_depth = 0;
    let mut cursor = parsed;
    for segment in path {
        match cursor.get(*segment) {
            Some(next) if next.is_object() => {
                cursor = next;
                existing_depth += 1;
            }
            Some(_) => {
                return Err(CogniaError::Parse(format!(
                    "JSON field '{}' exists but is not an object",
                    path[..=existing_depth].join(".")
                )));
            }
            None => break,
        }
    }

    // Span of the ancestor object's opening brace.
    let ancestor_open = locate_json_object_open(raw, &path[..existing_depth])
        .ok_or_else(|| CogniaError::Parse("Could not locate JSON insertion point".to_string()))?;

    let indent_unit = detect_json_indent(raw);
    let base_indent = indent_unit.repeat(existing_depth + 1);

    // Build the nested payload for the missing tail of the path.
    let missing = &path[existing_depth..];
    let eol = line_ending(raw);
    let mut payload = String::new();
    for (i, segment) in missing.iter().enumerate() {
        let indent = format!("{}{}", base_indent, indent_unit.repeat(i));
        if i + 1 == missing.len() {
            payload.push_str(&format!(
                "{}{}: {}",
                indent,
                escape_json_string(segment),
                escape_json_string(value)
            ));
        } else {
            payload.push_str(&format!(
                "{}{}: {{{}",
                indent,
                escape_json_string(segment),
                eol
            ));
        }
    }
    for i in (0..missing.len().saturating_sub(1)).rev() {
        let indent = format!("{}{}", base_indent, indent_unit.repeat(i));
        payload.push_str(&format!("{}{}}}", eol, indent));
    }

    // Insert right after the opening brace. If the object already has members,
    // terminate our payload with a comma.
    let after_open = ancestor_open + 1;
    let rest = raw[after_open..].trim_start();
    let object_has_members = !rest.starts_with('}');
    let insertion = if object_has_members {
        format!("{}{},", eol, payload)
    } else {
        format!("{}{}{}", eol, payload, eol)
    };

    let mut content = String::with_capacity(raw.len() + insertion.len());
    content.push_str(&raw[..after_open]);
    content.push_str(&insertion);
    content.push_str(&raw[after_open..]);
    Ok(content)
}

/// Byte offset of the `{` opening the object at `path` (root for empty path).
fn locate_json_object_open(raw: &str, path: &[&str]) -> Option<usize> {
    let bytes = raw.as_bytes();
    let mut pos = 0;
    while pos < bytes.len() && matches!(bytes[pos], b' ' | b'\t' | b'\r' | b'\n') {
        pos += 1;
    }
    if bytes.get(pos) != Some(&b'{') {
        return None;
    }
    if path.is_empty() {
        return Some(pos);
    }
    // Reuse the span scanner trick: locate the key's object value by scanning.
    // We track positions with a simple stack-based walk.
    fn walk(raw: &str, start: usize, path: &[&str]) -> Option<usize> {
        let bytes = raw.as_bytes();
        let mut pos = start + 1; // after '{'
        loop {
            while pos < bytes.len() && matches!(bytes[pos], b' ' | b'\t' | b'\r' | b'\n' | b',') {
                pos += 1;
            }
            match bytes.get(pos)? {
                b'}' => return None,
                b'"' => {
                    let (key, key_end) = read_json_string(raw, pos)?;
                    pos = key_end;
                    while pos < bytes.len() && matches!(bytes[pos], b' ' | b'\t' | b'\r' | b'\n') {
                        pos += 1;
                    }
                    if bytes.get(pos) != Some(&b':') {
                        return None;
                    }
                    pos += 1;
                    while pos < bytes.len() && matches!(bytes[pos], b' ' | b'\t' | b'\r' | b'\n') {
                        pos += 1;
                    }
                    if key == path[0] && bytes.get(pos) == Some(&b'{') {
                        if path.len() == 1 {
                            return Some(pos);
                        }
                        return walk(raw, pos, &path[1..]);
                    }
                    pos = skip_json_value(raw, pos)?;
                }
                _ => return None,
            }
        }
    }
    fn read_json_string(raw: &str, start: usize) -> Option<(String, usize)> {
        let bytes = raw.as_bytes();
        if bytes.get(start) != Some(&b'"') {
            return None;
        }
        let mut pos = start + 1;
        let mut value = String::new();
        while pos < bytes.len() {
            match bytes[pos] {
                b'"' => return Some((value, pos + 1)),
                b'\\' => {
                    if pos + 1 < bytes.len() {
                        value.push(bytes[pos + 1] as char);
                        pos += 2;
                    } else {
                        return None;
                    }
                }
                b => {
                    value.push(b as char);
                    pos += 1;
                }
            }
        }
        None
    }
    fn skip_json_value(raw: &str, start: usize) -> Option<usize> {
        let bytes = raw.as_bytes();
        match bytes.get(start)? {
            b'"' => read_json_string(raw, start).map(|(_, end)| end),
            b'{' | b'[' => {
                let open = bytes[start];
                let close = if open == b'{' { b'}' } else { b']' };
                let mut depth = 0usize;
                let mut pos = start;
                while pos < bytes.len() {
                    match bytes[pos] {
                        b'"' => {
                            pos = read_json_string(raw, pos)?.1;
                            continue;
                        }
                        b if b == open => depth += 1,
                        b if b == close => {
                            depth -= 1;
                            if depth == 0 {
                                return Some(pos + 1);
                            }
                        }
                        _ => {}
                    }
                    pos += 1;
                }
                None
            }
            _ => {
                let mut pos = start;
                while pos < bytes.len() && !matches!(bytes[pos], b',' | b'}' | b']') {
                    pos += 1;
                }
                Some(pos)
            }
        }
    }
    walk(raw, pos, path)
}

/// Detect the indentation unit used by a JSON document (defaults to 2 spaces).
fn detect_json_indent(raw: &str) -> String {
    for line in raw.lines().skip(1) {
        let stripped = line.trim_start();
        if stripped.is_empty() || stripped == "}" {
            continue;
        }
        let lead = &line[..line.len() - stripped.len()];
        if !lead.is_empty() {
            return lead.to_string();
        }
    }
    "  ".to_string()
}

// --- GoMod ------------------------------------------------------------------

fn render_go_mod(
    target: &PinTarget,
    old: &str,
    created: bool,
    new_version: &str,
) -> CogniaResult<Rendered> {
    let directive = target.field_path.first().copied().unwrap_or("go");
    // `go` directive: bare version (1.22.0). `toolchain` directive: go-prefixed.
    let format_value = |old_value: Option<&str>| -> String {
        let stripped_old = old_value.map(|v| v.strip_prefix("go").unwrap_or(v));
        let formatted = format_pin_value(stripped_old, new_version);
        format!("{}{}", target.value_prefix, formatted)
    };

    if created {
        return Err(CogniaError::Provider(
            "Cannot create go.mod via pin write-back; run 'go mod init' first".to_string(),
        ));
    }

    let mut offset = 0usize;
    for line in old.split_inclusive('\n') {
        let bare = line.trim_end_matches(['\n', '\r']);
        let trimmed = bare.trim_start();
        let lead = bare.len() - trimmed.len();
        // Directives are top-level: `go 1.22.0` / `toolchain go1.22.1`
        if let Some(rest) = trimmed.strip_prefix(directive) {
            if rest.starts_with(' ') || rest.starts_with('\t') {
                let value_lead = rest.len() - rest.trim_start().len();
                let value_token = rest.split_whitespace().next().unwrap_or("");
                if !value_token.is_empty() {
                    let start = offset + lead + directive.len() + value_lead;
                    let end = start + value_token.len();
                    let new_value = format_value(Some(value_token));
                    let mut content = String::with_capacity(old.len());
                    content.push_str(&old[..start]);
                    content.push_str(&new_value);
                    content.push_str(&old[end..]);
                    let written = new_value
                        .strip_prefix(target.value_prefix)
                        .unwrap_or(&new_value)
                        .to_string();
                    return Ok((
                        content,
                        Some(directive.to_string()),
                        Some(value_token.to_string()),
                        written,
                    ));
                }
            }
        }
        offset += line.len();
    }

    // Directive missing: append it.
    let eol = line_ending(old);
    let mut content = old.to_string();
    if !old.is_empty() && !has_trailing_newline(old) {
        content.push_str(eol);
    }
    let new_value = format_value(None);
    content.push_str(&format!("{} {}{}", directive, new_value, eol));
    let written = new_value
        .strip_prefix(target.value_prefix)
        .unwrap_or(&new_value)
        .to_string();
    Ok((content, Some(directive.to_string()), None, written))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn render(env_type: &str, source: &str, old: Option<&str>, new_version: &str) -> PinDiff {
        let target = source_to_pin_target(env_type, source)
            .unwrap_or_else(|| panic!("no target for {}/{}", env_type, source));
        render_pin_update(&target, source, Path::new("X"), old, new_version).expect("render failed")
    }

    // --- format_pin_value -----------------------------------------------

    #[test]
    fn format_keeps_bare_precision() {
        assert_eq!(format_pin_value(Some("20"), "22.2.0"), "22");
        assert_eq!(format_pin_value(Some("3.12"), "3.13.2"), "3.13");
        assert_eq!(format_pin_value(Some("20.11.1"), "22.2.0"), "22.2.0");
    }

    #[test]
    fn format_keeps_operator_and_precision() {
        assert_eq!(format_pin_value(Some(">=3.10"), "3.13.2"), ">=3.13");
        assert_eq!(format_pin_value(Some("^18"), "22.2.0"), "^22");
        assert_eq!(format_pin_value(Some("~16.1"), "18.19.0"), "~18.19");
    }

    #[test]
    fn format_leaves_floating_aliases() {
        assert_eq!(format_pin_value(Some("lts"), "22.2.0"), "lts");
        assert_eq!(format_pin_value(Some("latest"), "22.2.0"), "latest");
        assert_eq!(format_pin_value(Some("lts/iron"), "22.2.0"), "lts/iron");
    }

    #[test]
    fn format_without_old_writes_verbatim() {
        assert_eq!(format_pin_value(None, "22.2.0"), "22.2.0");
    }

    #[test]
    fn format_non_numeric_old_writes_verbatim() {
        assert_eq!(format_pin_value(Some("stable"), "1.79.0"), "stable");
        assert_eq!(format_pin_value(Some("system"), "1.79.0"), "1.79.0");
    }

    // --- PlainVersion ------------------------------------------------------

    #[test]
    fn plain_replaces_value_preserving_comments_and_crlf() {
        let old = "# pinned for CI\r\n20.11.1\r\n";
        let diff = render("node", ".nvmrc", Some(old), "20.12.2");
        assert_eq!(diff.new_content, "# pinned for CI\r\n20.12.2\r\n");
        assert_eq!(diff.old_value.as_deref(), Some("20.11.1"));
        assert!(!diff.created);
    }

    #[test]
    fn plain_preserves_missing_trailing_newline() {
        let diff = render("node", ".nvmrc", Some("20.11.1"), "20.12.2");
        assert_eq!(diff.new_content, "20.12.2");
    }

    #[test]
    fn plain_keeps_partial_pin_precision() {
        let diff = render("node", ".nvmrc", Some("20\n"), "22.2.0");
        assert_eq!(diff.new_content, "22\n");
        assert_eq!(diff.new_value, "22");
    }

    #[test]
    fn plain_creates_file_with_newline() {
        let diff = render("node", ".nvmrc", None, "20.12.2");
        assert!(diff.created);
        assert_eq!(diff.new_content, "20.12.2\n");
    }

    #[test]
    fn plain_alias_pin_is_unchanged() {
        let diff = render("node", ".nvmrc", Some("lts\n"), "22.2.0");
        assert!(diff.unchanged);
        assert_eq!(diff.new_content, "lts\n");
    }

    #[test]
    fn runtime_txt_keeps_python_prefix() {
        let diff = render("python", "runtime.txt", Some("python-3.12.1\n"), "3.12.4");
        assert_eq!(diff.new_content, "python-3.12.4\n");
        assert_eq!(diff.old_value.as_deref(), Some("3.12.1"));
    }

    // --- KeyValueLine -------------------------------------------------------

    #[test]
    fn tool_versions_edits_only_matching_line() {
        let old = "# tools\npython 3.12.1\nnodejs 20.11.1 # keep in sync\nrust 1.79.0\n";
        let diff = render("node", ".tool-versions", Some(old), "20.12.2");
        assert_eq!(
            diff.new_content,
            "# tools\npython 3.12.1\nnodejs 20.12.2 # keep in sync\nrust 1.79.0\n"
        );
        assert_eq!(diff.field.as_deref(), Some("nodejs"));
    }

    #[test]
    fn tool_versions_appends_when_missing() {
        let old = "python 3.12.1\n";
        let diff = render("node", ".tool-versions", Some(old), "20.12.2");
        assert_eq!(diff.new_content, "python 3.12.1\nnodejs 20.12.2\n");
        assert_eq!(diff.old_value, None);
    }

    #[test]
    fn tool_versions_accepts_alias_key() {
        let old = "node 20.11.1\n";
        let diff = render("node", ".tool-versions", Some(old), "20.12.2");
        assert_eq!(diff.new_content, "node 20.12.2\n");
    }

    #[test]
    fn sdkmanrc_equals_separator() {
        let old = "# sdkman\njava=17.0.2-tem\ngradle=8.5\n";
        let diff = render("java", ".sdkmanrc", Some(old), "21.0.3-tem");
        assert_eq!(diff.new_content, "# sdkman\njava=21.0.3-tem\ngradle=8.5\n");
    }

    // --- Toml ----------------------------------------------------------------

    #[test]
    fn pyproject_requires_python_keeps_operator_and_format() {
        let old = "[project]\nname = \"demo\"  # my app\nrequires-python = \">=3.10\"\n\n[tool.black]\nline-length = 100\n";
        let diff = render(
            "python",
            "pyproject.toml (project.requires-python)",
            Some(old),
            "3.13.2",
        );
        assert_eq!(
            diff.new_content,
            "[project]\nname = \"demo\"  # my app\nrequires-python = \">=3.13\"\n\n[tool.black]\nline-length = 100\n"
        );
        assert_eq!(diff.old_value.as_deref(), Some(">=3.10"));
        assert_eq!(diff.new_value, ">=3.13");
    }

    #[test]
    fn cargo_toml_rust_version() {
        let old = "[package]\nname = \"demo\"\nrust-version = \"1.70\"\nedition = \"2021\"\n";
        let diff = render("rust", "Cargo.toml (rust-version)", Some(old), "1.79.0");
        assert_eq!(
            diff.new_content,
            "[package]\nname = \"demo\"\nrust-version = \"1.79\"\nedition = \"2021\"\n"
        );
    }

    #[test]
    fn rust_toolchain_toml_channel() {
        let old = "[toolchain]\nchannel = \"1.78.0\"\ncomponents = [\"rustfmt\"]\n";
        let diff = render("rust", "rust-toolchain.toml", Some(old), "1.79.0");
        assert_eq!(
            diff.new_content,
            "[toolchain]\nchannel = \"1.79.0\"\ncomponents = [\"rustfmt\"]\n"
        );
    }

    #[test]
    fn mise_toml_string_form() {
        let old = "# project tools\n[tools]\nnode = \"20\"   # dev runtime\npython = \"3.12\"\n";
        let diff = render("node", "mise.toml", Some(old), "22.2.0");
        assert_eq!(
            diff.new_content,
            "# project tools\n[tools]\nnode = \"22\"   # dev runtime\npython = \"3.12\"\n"
        );
    }

    #[test]
    fn mise_toml_inline_table_form() {
        let old = "[tools]\nnode = { version = \"20\", postinstall = \"corepack enable\" }\n";
        let diff = render("node", "mise.toml", Some(old), "22.2.0");
        assert!(diff.new_content.contains("version = \"22\""));
        assert!(diff
            .new_content
            .contains("postinstall = \"corepack enable\""));
    }

    #[test]
    fn mise_toml_creates_tools_section() {
        let old = "[env]\nFOO = \"bar\"\n";
        let diff = render("node", "mise.toml", Some(old), "22.2.0");
        let parsed: toml::Value = toml::from_str(&diff.new_content).expect("valid toml");
        assert_eq!(
            parsed["tools"]["node"].as_str(),
            Some("22.2.0"),
            "content: {}",
            diff.new_content
        );
        // Untouched section survives.
        assert_eq!(parsed["env"]["FOO"].as_str(), Some("bar"));
    }

    #[test]
    fn toml_invalid_content_errors() {
        let target = source_to_pin_target("rust", "rust-toolchain.toml").unwrap();
        let result = render_pin_update(
            &target,
            "rust-toolchain.toml",
            Path::new("X"),
            Some("[toolchain\nbroken"),
            "1.79.0",
        );
        assert!(result.is_err());
    }

    // --- Json ------------------------------------------------------------------

    #[test]
    fn package_json_replaces_volta_node_only() {
        let old = "{\n  \"name\": \"demo\",\n  \"volta\": {\n    \"node\": \"20.11.1\",\n    \"npm\": \"10.2.4\"\n  },\n  \"engines\": {\n    \"node\": \">=18\"\n  }\n}\n";
        let diff = render("node", "package.json (volta.node)", Some(old), "20.12.2");
        assert_eq!(
            diff.new_content,
            "{\n  \"name\": \"demo\",\n  \"volta\": {\n    \"node\": \"20.12.2\",\n    \"npm\": \"10.2.4\"\n  },\n  \"engines\": {\n    \"node\": \">=18\"\n  }\n}\n"
        );
    }

    #[test]
    fn package_json_engines_keeps_range_shape() {
        let old = "{\n  \"engines\": {\n    \"node\": \">=18\"\n  }\n}\n";
        let diff = render("node", "package.json (engines.node)", Some(old), "22.2.0");
        assert!(diff.new_content.contains("\">=22\""));
        assert_eq!(diff.new_value, ">=22");
    }

    #[test]
    fn package_json_inserts_missing_volta_section() {
        let old = "{\n  \"name\": \"demo\",\n  \"version\": \"1.0.0\"\n}\n";
        let diff = render("node", "package.json (volta.node)", Some(old), "20.12.2");
        let parsed: serde_json::Value = serde_json::from_str(&diff.new_content).expect("valid");
        assert_eq!(parsed["volta"]["node"].as_str(), Some("20.12.2"));
        assert_eq!(parsed["name"].as_str(), Some("demo"));
        // The original lines are untouched.
        assert!(diff.new_content.contains("\"name\": \"demo\""));
    }

    #[test]
    fn package_json_inserts_node_into_existing_volta() {
        let old = "{\n  \"volta\": {\n    \"npm\": \"10.2.4\"\n  }\n}\n";
        let diff = render("node", "package.json (volta.node)", Some(old), "20.12.2");
        let parsed: serde_json::Value = serde_json::from_str(&diff.new_content).expect("valid");
        assert_eq!(parsed["volta"]["node"].as_str(), Some("20.12.2"));
        assert_eq!(parsed["volta"]["npm"].as_str(), Some("10.2.4"));
    }

    #[test]
    fn global_json_sdk_version() {
        let old = "{\n  \"sdk\": {\n    \"version\": \"8.0.100\",\n    \"rollForward\": \"latestFeature\"\n  }\n}\n";
        let diff = render("dotnet", "global.json (sdk.version)", Some(old), "8.0.204");
        assert!(diff.new_content.contains("\"version\": \"8.0.204\""));
        assert!(diff
            .new_content
            .contains("\"rollForward\": \"latestFeature\""));
    }

    #[test]
    fn json_with_escaped_strings_before_target() {
        let old = "{\n  \"description\": \"say \\\"hi\\\"\",\n  \"engines\": {\n    \"node\": \"20.11.1\"\n  }\n}\n";
        let diff = render("node", "package.json (engines.node)", Some(old), "20.12.2");
        assert!(diff.new_content.contains("\"node\": \"20.12.2\""));
        assert!(diff.new_content.contains("say \\\"hi\\\""));
    }

    #[test]
    fn json_invalid_content_errors() {
        let target = source_to_pin_target("node", "package.json (engines.node)").unwrap();
        let result = render_pin_update(
            &target,
            "package.json (engines.node)",
            Path::new("X"),
            Some("{ not json"),
            "20.12.2",
        );
        assert!(result.is_err());
    }

    #[test]
    fn json_created_builds_minimal_document() {
        let diff = render("dotnet", "global.json (sdk.version)", None, "8.0.204");
        let parsed: serde_json::Value = serde_json::from_str(&diff.new_content).expect("valid");
        assert_eq!(parsed["sdk"]["version"].as_str(), Some("8.0.204"));
        assert!(diff.created);
    }

    // --- GoMod --------------------------------------------------------------

    #[test]
    fn go_mod_edits_go_directive_only() {
        let old =
            "module example.com/demo\n\ngo 1.21.0\n\nrequire (\n\tgolang.org/x/sys v0.1.0\n)\n";
        let diff = render("go", "go.mod (go)", Some(old), "1.22.3");
        assert_eq!(
            diff.new_content,
            "module example.com/demo\n\ngo 1.22.3\n\nrequire (\n\tgolang.org/x/sys v0.1.0\n)\n"
        );
    }

    #[test]
    fn go_mod_toolchain_keeps_go_prefix() {
        let old = "module demo\n\ngo 1.21.0\n\ntoolchain go1.21.5\n";
        let diff = render("go", "go.mod (toolchain)", Some(old), "1.22.3");
        assert_eq!(
            diff.new_content,
            "module demo\n\ngo 1.21.0\n\ntoolchain go1.22.3\n"
        );
        assert_eq!(diff.new_value, "1.22.3");
    }

    #[test]
    fn go_mod_appends_missing_toolchain() {
        let old = "module demo\n\ngo 1.21.0\n";
        let diff = render("go", "go.mod (toolchain)", Some(old), "1.22.3");
        assert_eq!(
            diff.new_content,
            "module demo\n\ngo 1.21.0\ntoolchain go1.22.3\n"
        );
    }

    #[test]
    fn go_mod_creation_is_rejected() {
        let target = source_to_pin_target("go", "go.mod (go)").unwrap();
        let result = render_pin_update(&target, "go.mod (go)", Path::new("X"), None, "1.22.3");
        assert!(result.is_err());
    }

    // --- source_to_pin_target -------------------------------------------------

    #[test]
    fn unwritable_sources_return_none() {
        assert!(source_to_pin_target("java", "pom.xml (maven.compiler.source)").is_none());
        assert!(source_to_pin_target("dart", "pubspec.yaml (environment.sdk)").is_none());
        assert!(source_to_pin_target("cpp", "CMakeLists.txt (CMAKE_CXX_STANDARD)").is_none());
        assert!(source_to_pin_target("node", "unknown-source").is_none());
    }

    #[test]
    fn every_writable_target_has_file_candidates() {
        // Spot-check the full env coverage of `.tool-versions`.
        for env in ["node", "python", "rust", "ruby", "zig", "elixir"] {
            let target = source_to_pin_target(env, ".tool-versions").unwrap();
            assert_eq!(target.kind, PinFileKind::KeyValueLine);
            assert!(!target.field_path.is_empty());
        }
    }

    // --- apply round-trip -----------------------------------------------------

    #[tokio::test]
    async fn apply_round_trip_with_tempdir() {
        let dir = tempfile::tempdir().expect("tempdir");
        let file = dir.path().join(".nvmrc");
        tokio::fs::write(&file, "20.11.1\n").await.expect("seed");

        let request = PinWriteRequest {
            env_type: "node".to_string(),
            source: ".nvmrc".to_string(),
            project_dir: dir.path().to_string_lossy().to_string(),
            file_path: None,
            new_version: "20.12.2".to_string(),
        };

        let preview = preview_pin_update(&request).await.expect("preview");
        assert_eq!(preview.new_content, "20.12.2\n");
        // Preview must not write.
        let on_disk = tokio::fs::read_to_string(&file).await.expect("read");
        assert_eq!(on_disk, "20.11.1\n");

        let applied = apply_pin_update(&request).await.expect("apply");
        assert!(!applied.unchanged);
        let on_disk = tokio::fs::read_to_string(&file).await.expect("read");
        assert_eq!(on_disk, "20.12.2\n");
    }

    #[tokio::test]
    async fn apply_creates_missing_file() {
        let dir = tempfile::tempdir().expect("tempdir");
        let request = PinWriteRequest {
            env_type: "node".to_string(),
            source: ".nvmrc".to_string(),
            project_dir: dir.path().to_string_lossy().to_string(),
            file_path: None,
            new_version: "20.12.2".to_string(),
        };
        let applied = apply_pin_update(&request).await.expect("apply");
        assert!(applied.created);
        let on_disk = tokio::fs::read_to_string(dir.path().join(".nvmrc"))
            .await
            .expect("read");
        assert_eq!(on_disk, "20.12.2\n");
    }
}
