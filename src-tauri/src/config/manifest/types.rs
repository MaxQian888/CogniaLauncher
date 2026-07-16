use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Reserved `[env]` key carrying the ordered list of dotenv files to load.
pub const ENV_FILES_KEY: &str = "_files";
/// Reserved `[env]` key carrying the dirs to prepend to PATH (project-relative).
pub const ENV_PATH_KEY: &str = "_path";
/// Reserved `[env]` key declaring a Python virtualenv to (create and)
/// activate on entry (mise `_.python.venv` parity, flattened to match the
/// `_files` / `_path` reserved-key convention).
pub const ENV_VENV_KEY: &str = "_venv";

/// Declarative manifest filename (project scope: searched upward from cwd).
pub const MANIFEST_FILENAME: &str = "cognia.toml";
/// Machine-scope manifest filename (lives in the app state directory).
pub const GLOBAL_MANIFEST_FILENAME: &str = "cognia.global.toml";

fn default_manifest_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Manifest {
    /// Format version for forward-compat parsing.
    #[serde(default = "default_manifest_version")]
    pub manifest_version: u32,
    #[serde(default)]
    pub project: ProjectInfo,
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
    #[serde(default)]
    pub custom_packages: Vec<CustomPackageDep>,
    #[serde(default)]
    pub platforms: HashMap<String, PlatformOverride>,
    #[serde(default)]
    pub profiles: HashMap<String, ProfileConfig>,
    /// User-defined version aliases: `env_type -> (alias name -> spec)`, e.g.
    /// `[alias.node] my-lts = "20"`. Aliases only NAME a version spec — they are
    /// NOT a code-execution surface, so they are deliberately excluded from the
    /// manifest security hash. v1 supports base + global scope only (no
    /// per-platform / per-profile alias tables).
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub alias: HashMap<String, HashMap<String, String>>,
    #[serde(default)]
    pub hooks: HooksConfig,
    /// Project environment block: static vars + dotenv files + PATH additions,
    /// applied on shell-hook activation. See [`EnvConfig`].
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
    /// Variable-name globs whose VALUES are masked in surfaced command output
    /// (hook/task/launch streams) — mise `redactions` parity, e.g.
    /// `redactions = ["*_TOKEN", "SECRET_*"]`. Purely an output filter (no
    /// code execution), so like `[alias]` it is NOT part of the security hash.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub redactions: Vec<String>,
    /// Project task definitions (mise `[tasks]` parity), run via
    /// `cognia run <name>` / the GUI Tasks panel. Tasks execute arbitrary
    /// commands, so the whole table is part of the manifest security surface.
    /// Across the layer chain a nearer layer REPLACES a same-named task
    /// wholesale (mise semantics).
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub tasks: HashMap<String, TaskConfig>,
    /// UI metadata carried for lossless round-trips of the legacy JSON
    /// export (bookmarks); hand-authored manifests never need it.
    #[serde(default, skip_serializing_if = "ManifestMeta::is_empty")]
    pub meta: ManifestMeta,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ManifestMeta {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bookmarks: Vec<String>,
}

impl ManifestMeta {
    pub fn is_empty(&self) -> bool {
        self.bookmarks.is_empty()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectInfo {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

/// Environment spec; accepts both the legacy plain-string form
/// (`node = "20.11.0"`) and the rich table form. Serializes back to the
/// plain string when only a version is set, keeping hand-written files clean.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(from = "EnvironmentSpecCompat", into = "EnvironmentSpecCompat")]
pub struct EnvironmentSpec {
    pub version: String,
    pub provider: Option<String>,
    pub components: Vec<String>,
    pub targets: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum EnvironmentSpecCompat {
    /// Legacy `node = "20.11.0"` shorthand.
    Version(String),
    Full {
        version: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        provider: Option<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        components: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        targets: Vec<String>,
    },
}

impl From<EnvironmentSpecCompat> for EnvironmentSpec {
    fn from(compat: EnvironmentSpecCompat) -> Self {
        match compat {
            EnvironmentSpecCompat::Version(version) => EnvironmentSpec {
                version,
                provider: None,
                components: Vec::new(),
                targets: Vec::new(),
            },
            EnvironmentSpecCompat::Full {
                version,
                provider,
                components,
                targets,
            } => EnvironmentSpec {
                version,
                provider,
                components,
                targets,
            },
        }
    }
}

impl From<EnvironmentSpec> for EnvironmentSpecCompat {
    fn from(spec: EnvironmentSpec) -> Self {
        if spec.provider.is_none() && spec.components.is_empty() && spec.targets.is_empty() {
            EnvironmentSpecCompat::Version(spec.version)
        } else {
            EnvironmentSpecCompat::Full {
                version: spec.version,
                provider: spec.provider,
                components: spec.components,
                targets: spec.targets,
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PackageDep {
    Simple(String),
    Detailed(DetailedPackageDep),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetailedPackageDep {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    #[serde(default)]
    pub optional: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub platforms: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomPackageDep {
    pub name: String,
    pub source: PackageSource,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub binaries: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum: Option<ChecksumSpec>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub post_install: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageSource {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub github: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asset_pattern: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecksumSpec {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha512: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PlatformOverride {
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProfileConfig {
    #[serde(default)]
    pub environments: HashMap<String, EnvironmentSpec>,
    #[serde(default)]
    pub packages: Vec<PackageDep>,
    #[serde(default, skip_serializing_if = "EnvConfig::is_empty")]
    pub env: EnvConfig,
}

/// One `[tasks.<name>]` definition (mise task parity). Accepts the string /
/// string-array shorthands (`build = "cargo build"`,
/// `check = ["cargo fmt --check", "cargo clippy"]`) and the full table form.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(from = "TaskConfigCompat", into = "TaskConfigCompat")]
pub struct TaskConfig {
    /// Shell commands run sequentially (a failure stops the task).
    pub run: Vec<String>,
    /// Shown in `cognia tasks` and the GUI Tasks panel.
    pub description: Option<String>,
    /// Alternative invocation names.
    pub aliases: Vec<String>,
    /// Tasks that must COMPLETE successfully before this one starts (they are
    /// scheduled automatically; failures abort, mise `depends`).
    pub depends: Vec<String>,
    /// Tasks scheduled to run AFTER this one succeeds (mise `depends_post`).
    pub depends_post: Vec<String>,
    /// Tasks this one must wait for IF they are already scheduled in the same
    /// run — unlike `depends`, they are not scheduled implicitly.
    pub wait_for: Vec<String>,
    /// Extra environment for the task process (rendered through the same
    /// template engine as `[env]`, after the project env).
    pub env: IndexMap<String, String>,
    /// Working directory, resolved against the defining layer's directory
    /// (defaults to that directory).
    pub dir: Option<String>,
    /// Freshness inputs: when every `outputs` path is newer than every
    /// matching `sources` path, the task is skipped as up-to-date.
    pub sources: Vec<String>,
    /// Freshness outputs (see `sources`).
    pub outputs: Vec<String>,
    /// Hidden from listings (still runnable / usable as a dependency).
    pub hide: bool,
    /// Suppress the task-runner's own progress framing (command output only).
    pub quiet: bool,
    /// Platform filter (same keys as hooks: "windows" / "macos" / "linux").
    pub platforms: Vec<String>,
    /// Override the shell used to run the commands (defaults to the platform
    /// shell used by hooks).
    pub shell: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TaskConfigCompat {
    /// `build = "cargo build"`
    Command(String),
    /// `check = ["cargo fmt --check", "cargo clippy"]`
    Commands(Vec<String>),
    Full {
        #[serde(default)]
        run: TaskRunCompat,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        description: Option<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        aliases: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        depends: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        depends_post: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        wait_for: Vec<String>,
        #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
        env: IndexMap<String, String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        dir: Option<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        sources: Vec<String>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        outputs: Vec<String>,
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        hide: bool,
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        quiet: bool,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        platforms: Vec<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        shell: Option<String>,
    },
}

/// `run` accepts a single command or a list.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TaskRunCompat {
    #[default]
    Empty,
    Command(String),
    Commands(Vec<String>),
}

impl From<TaskRunCompat> for Vec<String> {
    fn from(compat: TaskRunCompat) -> Self {
        match compat {
            TaskRunCompat::Empty => Vec::new(),
            TaskRunCompat::Command(cmd) => vec![cmd],
            TaskRunCompat::Commands(cmds) => cmds,
        }
    }
}

impl From<TaskConfigCompat> for TaskConfig {
    fn from(compat: TaskConfigCompat) -> Self {
        match compat {
            TaskConfigCompat::Command(cmd) => TaskConfig {
                run: vec![cmd],
                ..Default::default()
            },
            TaskConfigCompat::Commands(cmds) => TaskConfig {
                run: cmds,
                ..Default::default()
            },
            TaskConfigCompat::Full {
                run,
                description,
                aliases,
                depends,
                depends_post,
                wait_for,
                env,
                dir,
                sources,
                outputs,
                hide,
                quiet,
                platforms,
                shell,
            } => TaskConfig {
                run: run.into(),
                description,
                aliases,
                depends,
                depends_post,
                wait_for,
                env,
                dir,
                sources,
                outputs,
                hide,
                quiet,
                platforms,
                shell,
            },
        }
    }
}

impl From<TaskConfig> for TaskConfigCompat {
    fn from(task: TaskConfig) -> Self {
        let plain = task.description.is_none()
            && task.aliases.is_empty()
            && task.depends.is_empty()
            && task.depends_post.is_empty()
            && task.wait_for.is_empty()
            && task.env.is_empty()
            && task.dir.is_none()
            && task.sources.is_empty()
            && task.outputs.is_empty()
            && !task.hide
            && !task.quiet
            && task.platforms.is_empty()
            && task.shell.is_none();
        if plain && task.run.len() == 1 {
            return TaskConfigCompat::Command(task.run.into_iter().next().unwrap());
        }
        if plain {
            return TaskConfigCompat::Commands(task.run);
        }
        TaskConfigCompat::Full {
            run: if task.run.len() == 1 {
                TaskRunCompat::Command(task.run.into_iter().next().unwrap())
            } else {
                TaskRunCompat::Commands(task.run)
            },
            description: task.description,
            aliases: task.aliases,
            depends: task.depends,
            depends_post: task.depends_post,
            wait_for: task.wait_for,
            env: task.env,
            dir: task.dir,
            sources: task.sources,
            outputs: task.outputs,
            hide: task.hide,
            quiet: task.quiet,
            platforms: task.platforms,
            shell: task.shell,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HooksConfig {
    #[serde(default)]
    pub post_install: Vec<HookCommand>,
    #[serde(default)]
    pub pre_update: Vec<HookCommand>,
    #[serde(default)]
    pub post_update: Vec<HookCommand>,
    /// Run when the shell hook activates this project's directory (mise
    /// `enter` hook). Executed by the cognia process (cwd = the declaring
    /// layer's directory), NOT emitted into the shell — env changes belong to
    /// `[env]`. Failures warn, never break the prompt.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub enter: Vec<HookCommand>,
    /// Run when the shell hook deactivates this project's directory (mise
    /// `leave` hook). Same execution model as `enter`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub leave: Vec<HookCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HookCommand {
    pub run: String,
    #[serde(default)]
    pub platforms: Vec<String>,
    /// Failure semantics: default (None) aborts the apply/update; `"warn"`
    /// downgrades a failure to a logged warning and continues.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub on_failure: Option<String>,
}

/// Project `[env]` block — environment side effects applied when a directory
/// is activated by the shell hook (mise `[env]` model):
///
/// ```toml
/// [env]
/// DATABASE_URL = "postgres://localhost/dev"  # static var
/// _files = [".env", ".env.local"]            # dotenv files, loaded in order
/// _path  = ["./bin", "./node_modules/.bin"]  # dirs prepended to PATH
/// ```
///
/// Static `vars` override values loaded from `_files`. Because `[env]` can
/// inject arbitrary variables it is part of the manifest security surface
/// (see `core::manifest_trust::manifest_security_hash`).
///
/// `vars` preserves declaration order (mise semantics): env values are
/// resolved top-to-bottom on activation, so a later var may template-reference
/// an earlier one. A value of `false` in the TOML unsets the variable
/// ([`EnvVar::Unset`], mise/proto `KEY = false`); a quoted `"false"` sets the
/// literal string.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct EnvConfig {
    /// Ordered `KEY = value` entries (everything except reserved keys).
    pub vars: IndexMap<String, EnvVar>,
    /// Reserved `_files`: dotenv files to load, in declared order.
    pub files: Vec<String>,
    /// Reserved `_path`: directories to prepend to PATH (project-relative).
    pub path_add: Vec<String>,
    /// Reserved `_venv`: Python virtualenv to (create and) activate on entry.
    pub venv: Option<VenvConfig>,
}

/// `[env]._venv` — auto-venv declaration (mise `_.python.venv` model):
///
/// ```toml
/// [env]
/// _venv = ".venv"                                   # activate-only shorthand
/// _venv = { path = ".venv", create = true, python = "3.12", uv_args = ["--seed"] }
/// ```
///
/// On activation the venv's bin dir is prepended to PATH (ahead of runtime
/// bins) and `VIRTUAL_ENV` is set. With `create = true` a missing venv is
/// created via `uv venv` when uv is installed, else `python -m venv`.
/// Creation runs commands with user-controlled arguments, so `_venv` is part
/// of the manifest security surface.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VenvConfig {
    /// Venv directory, resolved against the declaring layer's directory.
    pub path: String,
    /// Create the venv when missing (default false: activate-only).
    #[serde(default)]
    pub create: bool,
    /// Python version/interpreter hint passed to the creator
    /// (`uv venv --python X` / used to pick the interpreter).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub python: Option<String>,
    /// Extra arguments for `uv venv`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub uv_args: Vec<String>,
    /// Extra arguments for `python -m venv`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub python_args: Vec<String>,
}

/// A single `[env]` variable directive: set to a (possibly templated) string,
/// or explicitly unset (`KEY = false`).
#[derive(Debug, Clone, PartialEq)]
pub enum EnvVar {
    Set(String),
    Unset,
}

impl EnvVar {
    /// The raw string value when set (before any template rendering), else None.
    pub fn as_str(&self) -> Option<&str> {
        match self {
            EnvVar::Set(v) => Some(v.as_str()),
            EnvVar::Unset => None,
        }
    }
}

/// Ergonomic comparison so `Set("x")` compares equal to `"x"` in tests/callers.
impl PartialEq<str> for EnvVar {
    fn eq(&self, other: &str) -> bool {
        matches!(self, EnvVar::Set(v) if v == other)
    }
}

impl EnvConfig {
    pub fn is_empty(&self) -> bool {
        self.vars.is_empty()
            && self.files.is_empty()
            && self.path_add.is_empty()
            && self.venv.is_none()
    }

    /// Layer `other` on top of `self` (later layer wins): vars override per-key
    /// (an overlay `Unset` overrides a base `Set` and vice-versa, preserving
    /// declaration order), files and path additions concatenate (other last),
    /// and an overlay `_venv` replaces the base one wholesale.
    pub fn merge(&mut self, other: &EnvConfig) {
        for (key, value) in &other.vars {
            self.vars.insert(key.clone(), value.clone());
        }
        self.files.extend(other.files.iter().cloned());
        self.path_add.extend(other.path_add.iter().cloned());
        if other.venv.is_some() {
            self.venv = other.venv.clone();
        }
    }
}

/// A single `[env]` value: a string (static var / single file or path), a list
/// of strings (the usual form for `_files` / `_path`), a bool (`false` unsets
/// a variable; `true` is ignored), or a table (only meaningful for `_venv`).
#[derive(Deserialize)]
#[serde(untagged)]
enum EnvValue {
    Bool(bool),
    Str(String),
    List(Vec<String>),
    Table(VenvTable),
}

/// Raw `_venv` table shape (untagged fallback; unknown fields ignored so a
/// stray table on a non-reserved key parses and is dropped).
#[derive(Deserialize, Default)]
struct VenvTable {
    #[serde(default)]
    path: Option<String>,
    #[serde(default)]
    create: bool,
    #[serde(default)]
    python: Option<String>,
    #[serde(default)]
    uv_args: Vec<String>,
    #[serde(default)]
    python_args: Vec<String>,
}

/// Default venv directory when `_venv` omits `path`.
const DEFAULT_VENV_PATH: &str = ".venv";

impl<'de> Deserialize<'de> for EnvConfig {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        // IndexMap preserves TOML document order for the static var entries.
        let raw: IndexMap<String, EnvValue> = IndexMap::deserialize(deserializer)?;
        let mut config = EnvConfig::default();
        for (key, value) in raw {
            match key.as_str() {
                ENV_FILES_KEY => {
                    config.files = match value {
                        EnvValue::List(list) => list,
                        EnvValue::Str(single) => vec![single],
                        EnvValue::Bool(_) | EnvValue::Table(_) => Vec::new(),
                    };
                }
                ENV_PATH_KEY => {
                    config.path_add = match value {
                        EnvValue::List(list) => list,
                        EnvValue::Str(single) => vec![single],
                        EnvValue::Bool(_) | EnvValue::Table(_) => Vec::new(),
                    };
                }
                ENV_VENV_KEY => {
                    config.venv = match value {
                        // `_venv = ".venv"` — activate-only shorthand.
                        EnvValue::Str(path) => Some(VenvConfig {
                            path,
                            create: false,
                            python: None,
                            uv_args: Vec::new(),
                            python_args: Vec::new(),
                        }),
                        EnvValue::Table(table) => Some(VenvConfig {
                            path: table
                                .path
                                .unwrap_or_else(|| DEFAULT_VENV_PATH.to_string()),
                            create: table.create,
                            python: table.python,
                            uv_args: table.uv_args,
                            python_args: table.python_args,
                        }),
                        EnvValue::Bool(_) | EnvValue::List(_) => None,
                    };
                }
                // Static vars: a string sets the value, `false` unsets it;
                // `true`, list- and table-typed non-reserved keys are ignored
                // (TOML has no env-var array/table semantics).
                _ => match value {
                    EnvValue::Str(single) => {
                        config.vars.insert(key, EnvVar::Set(single));
                    }
                    EnvValue::Bool(false) => {
                        config.vars.insert(key, EnvVar::Unset);
                    }
                    EnvValue::Bool(true) | EnvValue::List(_) | EnvValue::Table(_) => {}
                },
            }
        }
        Ok(config)
    }
}

impl Serialize for EnvConfig {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        use serde::ser::SerializeMap;

        let mut len = self.vars.len();
        if !self.files.is_empty() {
            len += 1;
        }
        if !self.path_add.is_empty() {
            len += 1;
        }
        if self.venv.is_some() {
            len += 1;
        }
        let mut map = serializer.serialize_map(Some(len))?;
        // Preserve declaration order for lossless round-trips (the security
        // hash sorts keys independently, so determinism there is unaffected).
        for (key, value) in &self.vars {
            match value {
                EnvVar::Set(v) => map.serialize_entry(key, v)?,
                EnvVar::Unset => map.serialize_entry(key, &false)?,
            }
        }
        if !self.files.is_empty() {
            map.serialize_entry(ENV_FILES_KEY, &self.files)?;
        }
        if !self.path_add.is_empty() {
            map.serialize_entry(ENV_PATH_KEY, &self.path_add)?;
        }
        if let Some(venv) = &self.venv {
            map.serialize_entry(ENV_VENV_KEY, venv)?;
        }
        map.end()
    }
}
