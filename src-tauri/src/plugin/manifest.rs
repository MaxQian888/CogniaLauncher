use crate::error::{CogniaError, CogniaResult};
use crate::plugin::extension_points::validate_manifest_plugin_points;
use semver::{Version, VersionReq};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

pub const SUPPORTED_LOG_LISTEN_FILTERS: &[&str] = &["plugin", "*"];

pub fn is_supported_log_listen_filter(filter: &str) -> bool {
    SUPPORTED_LOG_LISTEN_FILTERS.contains(&filter)
}

/// Prefixes for parameterized activation events (`on<Kind>:<suffix>`).
pub const SUPPORTED_ACTIVATION_EVENT_PREFIXES: &[&str] =
    &["onCommand:", "onView:", "onEvent:"];

/// Whether an activation event string is well-formed: `*`, `onStartupFinished`,
/// or one of the `on<Kind>:<suffix>` forms with a non-empty suffix.
pub fn is_supported_activation_event(event: &str) -> bool {
    if event == "*" || event == "onStartupFinished" {
        return true;
    }
    SUPPORTED_ACTIVATION_EVENT_PREFIXES
        .iter()
        .any(|prefix| event.starts_with(prefix) && event.len() > prefix.len())
}

/// Plugin manifest parsed from plugin.toml
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub plugin: PluginMeta,
    #[serde(default)]
    pub tools: Vec<ToolDeclaration>,
    #[serde(default)]
    pub permissions: PluginPermissions,
    /// i18n locale map: { "en": { "key": "value" }, "zh": { "key": "值" } }
    /// Plugins can provide their own translations in the manifest or in separate files.
    #[serde(default)]
    pub locales: std::collections::HashMap<String, std::collections::HashMap<String, String>>,
    /// Optional UI configuration for iframe-mode plugins
    #[serde(default)]
    pub ui: Option<UiConfig>,
    /// Optional dependency declarations
    #[serde(default)]
    pub dependencies: PluginDependencies,
    /// Per-plugin settings schema (rendered as a form in the UI)
    #[serde(default)]
    pub settings: Vec<SettingDeclaration>,
    /// Declarative contributions to launcher surfaces (command palette, etc.)
    #[serde(default)]
    pub contributes: PluginContributions,
}

/// Declarative contributions a plugin adds to launcher surfaces.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginContributions {
    /// Command-palette entries that invoke the plugin's tools.
    #[serde(default)]
    pub commands: Vec<CommandContribution>,
}

/// A command-palette entry that invokes one of the plugin's declared tools.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandContribution {
    pub id: String,
    #[serde(alias = "title_en")]
    pub title_en: String,
    #[serde(default, alias = "title_zh")]
    pub title_zh: Option<String>,
    #[serde(default)]
    pub description_en: Option<String>,
    #[serde(default)]
    pub description_zh: Option<String>,
    #[serde(default = "default_command_icon")]
    pub icon: String,
    /// Tool id this command runs (must match a declared `[[tools]].id`).
    pub tool: String,
    /// Optional JSON args seeded as the tool's pending input.
    #[serde(default)]
    pub args: Option<serde_json::Value>,
    /// Optional gating expression (currently only evaluated client-side).
    #[serde(default)]
    pub when: Option<String>,
    /// Target surface: "palette" (default), "menu", or "context" (forward-compat).
    #[serde(default)]
    pub context: Option<String>,
}

fn default_command_icon() -> String {
    "Terminal".to_string()
}

/// A setting declared by a plugin in plugin.toml
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingDeclaration {
    pub id: String,
    /// Type: "string", "number", "boolean", "select"
    #[serde(alias = "type", rename = "type")]
    pub setting_type: String,
    #[serde(alias = "label_en")]
    pub label_en: String,
    #[serde(default, alias = "label_zh")]
    pub label_zh: Option<String>,
    #[serde(default)]
    pub description_en: Option<String>,
    #[serde(default)]
    pub description_zh: Option<String>,
    #[serde(default)]
    pub default: Option<serde_json::Value>,
    #[serde(default)]
    pub required: bool,
    /// For "number" type
    #[serde(default)]
    pub min: Option<f64>,
    #[serde(default)]
    pub max: Option<f64>,
    /// For "select" type
    #[serde(default)]
    pub options: Vec<SettingOption>,
}

/// Option for a "select" type setting
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingOption {
    pub value: String,
    pub label_en: String,
    #[serde(default)]
    pub label_zh: Option<String>,
}

/// Dependencies declared by a plugin
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PluginDependencies {
    /// Other plugin IDs this plugin depends on
    #[serde(alias = "requires_plugins")]
    pub requires_plugins: Vec<String>,
    /// Provider IDs this plugin needs (e.g. "npm", "pip")
    #[serde(alias = "requires_providers")]
    pub requires_providers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginMeta {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub authors: Vec<String>,
    pub license: Option<String>,
    pub repository: Option<String>,
    pub homepage: Option<String>,
    #[serde(alias = "min_cognia_version")]
    pub min_cognia_version: Option<String>,
    /// Optional semver tool contract version (defaults to host-supported contract)
    #[serde(default, alias = "tool_contract_version")]
    pub tool_contract_version: Option<String>,
    /// Optional semver range for host compatibility (e.g. ">=0.1.0, <1.0.0")
    #[serde(default, alias = "compatible_cognia_versions")]
    pub compatible_cognia_versions: Option<String>,
    pub icon: Option<PluginIcon>,
    /// URL to check for updates (returns JSON with latest version + download URL)
    #[serde(alias = "update_url")]
    pub update_url: Option<String>,
    /// System events this plugin wants to listen for (e.g. ["package_installed", "env_changed"])
    #[serde(default, alias = "listen_events")]
    pub listen_events: Vec<String>,
    /// Log sources this plugin wants to observe (currently "plugin" or "*")
    #[serde(default, alias = "listen_logs")]
    pub listen_logs: Vec<String>,
    /// Declarative activation events. When present, the plugin is eagerly
    /// activated (WASM loaded + optional `cognia_on_activate` called) when a
    /// matching trigger fires. Forms: `*`, `onStartupFinished`,
    /// `onCommand:<toolId>`, `onView:<route>`, `onEvent:<name>`. Empty = keep the
    /// default lazy-load-on-first-call behavior.
    #[serde(default, alias = "activation_events")]
    pub activation_events: Vec<String>,
    /// Proposed (experimental) API proposals this plugin opts into. Calling a
    /// `stability: "proposed"` host function requires listing its proposal here.
    #[serde(default, alias = "enabled_api_proposals")]
    pub enabled_api_proposals: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginIcon {
    pub path: String,
}

/// A tool declared by a plugin
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolDeclaration {
    pub id: String,
    #[serde(alias = "name_en")]
    pub name_en: String,
    #[serde(alias = "name_zh")]
    pub name_zh: Option<String>,
    #[serde(alias = "description_en")]
    pub description_en: String,
    #[serde(alias = "description_zh")]
    pub description_zh: Option<String>,
    #[serde(default = "default_category")]
    pub category: String,
    #[serde(default)]
    pub keywords: Vec<String>,
    #[serde(default = "default_icon")]
    pub icon: String,
    /// Optional capability declarations used by unified toolbox contract
    #[serde(default)]
    pub capabilities: Vec<String>,
    pub entry: String,
    /// UI rendering mode: text (default), declarative (JSON UI blocks), or iframe (custom HTML)
    #[serde(default, alias = "ui_mode")]
    pub ui_mode: UiMode,
    /// Input content types this tool accepts (unified toolbox data-type ids).
    /// Non-empty opts the tool into smart-detection and send-to targeting.
    #[serde(default, alias = "accepted_data_types")]
    pub accepted_data_types: Vec<String>,
    /// Primary output content type (send-to source matching).
    #[serde(default, alias = "produces_data_type")]
    pub produces_data_type: Option<String>,
}

/// The unified toolbox data-type ids — must stay in sync with the frontend
/// `ToolDataType` union in `types/toolbox.ts`.
pub const SUPPORTED_TOOL_DATA_TYPES: &[&str] = &[
    "text",
    "json",
    "jwt",
    "base64",
    "base64url",
    "hex",
    "url",
    "uuid",
    "unix-timestamp",
    "iso-datetime",
    "yaml",
    "xml",
    "csv",
    "toml",
    "color",
    "number",
    "markdown",
    "html",
];

fn is_supported_tool_data_type(value: &str) -> bool {
    SUPPORTED_TOOL_DATA_TYPES.contains(&value)
}

fn default_category() -> String {
    "developer".to_string()
}

fn default_icon() -> String {
    "Wrench".to_string()
}

/// UI rendering mode for a plugin tool
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum UiMode {
    #[default]
    Text,
    Declarative,
    Iframe,
}

/// UI configuration for iframe-mode plugins
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiConfig {
    /// Entry HTML file relative to plugin directory (e.g. "ui/index.html")
    pub entry: String,
    /// Preferred width in pixels
    #[serde(default = "default_ui_width")]
    pub width: u32,
    /// Preferred height in pixels
    #[serde(default = "default_ui_height")]
    pub height: u32,
    /// Whether the view is resizable
    #[serde(default = "default_ui_resizable")]
    pub resizable: bool,
}

fn default_ui_width() -> u32 {
    800
}
fn default_ui_height() -> u32 {
    600
}
fn default_ui_resizable() -> bool {
    true
}

/// Permissions declared by a plugin (capability-based)
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PluginPermissions {
    #[serde(alias = "ui_feedback")]
    pub ui_feedback: bool,
    #[serde(alias = "ui_dialog")]
    pub ui_dialog: bool,
    #[serde(alias = "ui_file_picker")]
    pub ui_file_picker: bool,
    #[serde(alias = "ui_navigation")]
    pub ui_navigation: bool,
    #[serde(alias = "fs_read")]
    pub fs_read: Vec<String>,
    #[serde(alias = "fs_write")]
    pub fs_write: Vec<String>,
    pub http: Vec<String>,
    #[serde(alias = "config_read")]
    pub config_read: bool,
    #[serde(alias = "config_write")]
    pub config_write: bool,
    #[serde(alias = "env_read")]
    pub env_read: bool,
    #[serde(alias = "pkg_search")]
    pub pkg_search: bool,
    #[serde(alias = "pkg_install")]
    pub pkg_install: bool,
    pub clipboard: bool,
    pub notification: bool,
    #[serde(alias = "process_exec")]
    pub process_exec: bool,
    // Extended SDK v1.1 permissions
    #[serde(alias = "download_read")]
    pub download_read: bool,
    #[serde(alias = "download_write")]
    pub download_write: bool,
    #[serde(alias = "git_read")]
    pub git_read: bool,
    #[serde(alias = "git_write")]
    pub git_write: bool,
    #[serde(alias = "health_read")]
    pub health_read: bool,
    #[serde(alias = "profiles_read")]
    pub profiles_read: bool,
    #[serde(alias = "profiles_write")]
    pub profiles_write: bool,
    #[serde(alias = "cache_read")]
    pub cache_read: bool,
    #[serde(alias = "cache_write")]
    pub cache_write: bool,
    #[serde(alias = "shell_read")]
    pub shell_read: bool,
    #[serde(alias = "wsl_read")]
    pub wsl_read: bool,
    #[serde(alias = "launch")]
    pub launch: bool,
}

impl PluginManifest {
    /// Parse a plugin.toml file
    pub fn from_file(path: &Path) -> CogniaResult<Self> {
        let content = std::fs::read_to_string(path).map_err(|e| {
            CogniaError::Plugin(format!(
                "Failed to read plugin manifest at {}: {}",
                path.display(),
                e
            ))
        })?;
        Self::from_str(&content)
    }

    /// Parse from TOML string
    #[allow(clippy::should_implement_trait)]
    pub fn from_str(content: &str) -> CogniaResult<Self> {
        let manifest: Self = toml::from_str(content)
            .map_err(|e| CogniaError::Plugin(format!("Invalid plugin manifest: {}", e)))?;
        manifest.validate()?;
        Ok(manifest)
    }

    /// Validate manifest fields
    fn validate(&self) -> CogniaResult<()> {
        if self.plugin.id.is_empty() {
            return Err(CogniaError::Plugin("Plugin id is required".into()));
        }
        if self.plugin.name.is_empty() {
            return Err(CogniaError::Plugin("Plugin name is required".into()));
        }
        if self.plugin.version.is_empty() {
            return Err(CogniaError::Plugin("Plugin version is required".into()));
        }
        if let Some(min_version) = &self.plugin.min_cognia_version {
            Version::parse(min_version).map_err(|e| {
                CogniaError::Plugin(format!(
                    "Invalid min_cognia_version '{}': {}",
                    min_version, e
                ))
            })?;
        }
        if let Some(contract_version) = &self.plugin.tool_contract_version {
            if contract_version.trim().is_empty() {
                return Err(CogniaError::Plugin(
                    "tool_contract_version must not be empty".into(),
                ));
            }
            Version::parse(contract_version).map_err(|e| {
                CogniaError::Plugin(format!(
                    "Invalid tool_contract_version '{}': {}",
                    contract_version, e
                ))
            })?;
        }
        if let Some(host_range) = &self.plugin.compatible_cognia_versions {
            if host_range.trim().is_empty() {
                return Err(CogniaError::Plugin(
                    "compatible_cognia_versions must not be empty".into(),
                ));
            }
            VersionReq::parse(host_range).map_err(|e| {
                CogniaError::Plugin(format!(
                    "Invalid compatible_cognia_versions '{}': {}",
                    host_range, e
                ))
            })?;
        }
        let mut seen_log_filters = HashSet::new();
        for log_filter in &self.plugin.listen_logs {
            let trimmed = log_filter.trim();
            if trimmed.is_empty() {
                return Err(CogniaError::Plugin(
                    "plugin.listen_logs must not contain empty values".into(),
                ));
            }
            if !is_supported_log_listen_filter(trimmed) {
                return Err(CogniaError::Plugin(format!(
                    "plugin.listen_logs contains unsupported filter '{}'",
                    trimmed
                )));
            }
            if !seen_log_filters.insert(trimmed.to_string()) {
                return Err(CogniaError::Plugin(format!(
                    "plugin.listen_logs contains duplicate filter '{}'",
                    trimmed
                )));
            }
        }
        let mut seen_activation = HashSet::new();
        for event in &self.plugin.activation_events {
            let trimmed = event.trim();
            if trimmed.is_empty() {
                return Err(CogniaError::Plugin(
                    "plugin.activation_events must not contain empty values".into(),
                ));
            }
            if !is_supported_activation_event(trimmed) {
                return Err(CogniaError::Plugin(format!(
                    "plugin.activation_events contains unsupported event '{}'",
                    trimmed
                )));
            }
            if !seen_activation.insert(trimmed.to_string()) {
                return Err(CogniaError::Plugin(format!(
                    "plugin.activation_events contains duplicate event '{}'",
                    trimmed
                )));
            }
            // onCommand referencing a missing tool is a warning, not an error
            // (matches the "warn but don't block" dependency philosophy).
            if let Some(tool_id) = trimmed.strip_prefix("onCommand:") {
                if !self.tools.iter().any(|t| t.id == tool_id) {
                    log::warn!(
                        "plugin.activation_events references onCommand:'{}' but no such tool is declared",
                        tool_id
                    );
                }
            }
        }
        let mut seen_proposals = HashSet::new();
        for proposal in &self.plugin.enabled_api_proposals {
            let trimmed = proposal.trim();
            if trimmed.is_empty() {
                return Err(CogniaError::Plugin(
                    "plugin.enabled_api_proposals must not contain empty values".into(),
                ));
            }
            if !seen_proposals.insert(trimmed.to_string()) {
                return Err(CogniaError::Plugin(format!(
                    "plugin.enabled_api_proposals contains duplicate proposal '{}'",
                    trimmed
                )));
            }
        }
        let mut seen_command_ids = HashSet::new();
        for command in &self.contributes.commands {
            if command.id.trim().is_empty() {
                return Err(CogniaError::Plugin(
                    "contributes.commands[].id must not be empty".into(),
                ));
            }
            if !seen_command_ids.insert(command.id.clone()) {
                return Err(CogniaError::Plugin(format!(
                    "contributes.commands contains duplicate id '{}'",
                    command.id
                )));
            }
            if command.title_en.trim().is_empty() {
                return Err(CogniaError::Plugin(format!(
                    "contributes.commands[{}].title_en must not be empty",
                    command.id
                )));
            }
            if !self.tools.iter().any(|t| t.id == command.tool) {
                return Err(CogniaError::Plugin(format!(
                    "contributes.commands[{}] references unknown tool '{}'",
                    command.id, command.tool
                )));
            }
        }
        // Validate plugin id format (reverse domain notation)
        if !self
            .plugin
            .id
            .chars()
            .all(|c| c.is_alphanumeric() || c == '.' || c == '-' || c == '_')
        {
            return Err(CogniaError::Plugin(format!(
                "Invalid plugin id '{}': must contain only alphanumeric, '.', '-', '_'",
                self.plugin.id
            )));
        }
        // Validate tools have unique ids
        let mut seen = std::collections::HashSet::new();
        let mut has_iframe_tool = false;
        for tool in &self.tools {
            if !seen.insert(&tool.id) {
                return Err(CogniaError::Plugin(format!(
                    "Duplicate tool id '{}' in plugin '{}'",
                    tool.id, self.plugin.id
                )));
            }
            if tool.entry.is_empty() {
                return Err(CogniaError::Plugin(format!(
                    "Tool '{}' in plugin '{}' has empty entry function",
                    tool.id, self.plugin.id
                )));
            }
            if tool.capabilities.iter().any(|cap| cap.trim().is_empty()) {
                return Err(CogniaError::Plugin(format!(
                    "Tool '{}' in plugin '{}' declares an empty capability",
                    tool.id, self.plugin.id
                )));
            }
            for data_type in &tool.accepted_data_types {
                if !is_supported_tool_data_type(data_type) {
                    return Err(CogniaError::Plugin(format!(
                        "Tool '{}' in plugin '{}' declares unsupported accepted_data_types value '{}'",
                        tool.id, self.plugin.id, data_type
                    )));
                }
            }
            if let Some(produced) = &tool.produces_data_type {
                if !is_supported_tool_data_type(produced) {
                    return Err(CogniaError::Plugin(format!(
                        "Tool '{}' in plugin '{}' declares unsupported produces_data_type value '{}'",
                        tool.id, self.plugin.id, produced
                    )));
                }
            }
            if tool.ui_mode == UiMode::Iframe {
                has_iframe_tool = true;
            }
        }
        // If any tool uses iframe mode, a [ui] section with entry is required
        if has_iframe_tool {
            match &self.ui {
                None => {
                    return Err(CogniaError::Plugin(format!(
                        "Plugin '{}' has iframe-mode tools but no [ui] section",
                        self.plugin.id
                    )));
                }
                Some(ui_config) if ui_config.entry.is_empty() => {
                    return Err(CogniaError::Plugin(format!(
                        "Plugin '{}' has iframe-mode tools but [ui] entry is empty",
                        self.plugin.id
                    )));
                }
                _ => {}
            }
        }
        validate_manifest_plugin_points(self)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_valid_manifest() {
        let toml = r#"
[plugin]
id = "com.example.json-tools"
name = "JSON Tools"
version = "1.0.0"
description = "Advanced JSON tools"
authors = ["Test Author"]

[[tools]]
id = "json-format"
name_en = "JSON Formatter"
description_en = "Format JSON"
category = "formatters"
keywords = ["json", "format"]
icon = "Braces"
entry = "format_json"

[permissions]
config_read = true
clipboard = true
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.plugin.id, "com.example.json-tools");
        assert_eq!(manifest.tools.len(), 1);
        assert_eq!(manifest.tools[0].entry, "format_json");
        assert!(manifest.permissions.config_read);
        assert!(manifest.permissions.clipboard);
        assert!(!manifest.permissions.pkg_install);
    }

    #[test]
    fn test_reject_empty_id() {
        let toml = r#"
[plugin]
id = ""
name = "Test"
version = "1.0.0"
"#;
        assert!(PluginManifest::from_str(toml).is_err());
    }

    #[test]
    fn test_parse_tool_data_type_declarations() {
        let toml = r#"
[plugin]
id = "com.example.data-types"
name = "Data Types"
version = "1.0.0"

[[tools]]
id = "json-view"
name_en = "JSON View"
description_en = "View JSON"
entry = "json_view"
accepted_data_types = ["json", "yaml"]
produces_data_type = "json"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools[0].accepted_data_types, vec!["json", "yaml"]);
        assert_eq!(manifest.tools[0].produces_data_type.as_deref(), Some("json"));
    }

    #[test]
    fn test_tool_data_types_default_empty_for_backward_compat() {
        let toml = r#"
[plugin]
id = "com.example.legacy"
name = "Legacy"
version = "1.0.0"

[[tools]]
id = "legacy-tool"
name_en = "Legacy Tool"
description_en = "No data types declared"
entry = "legacy_tool"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert!(manifest.tools[0].accepted_data_types.is_empty());
        assert!(manifest.tools[0].produces_data_type.is_none());
    }

    #[test]
    fn test_reject_unknown_accepted_data_type() {
        let toml = r#"
[plugin]
id = "com.example.bad-types"
name = "Bad Types"
version = "1.0.0"

[[tools]]
id = "bad-tool"
name_en = "Bad Tool"
description_en = "Bad"
entry = "bad_tool"
accepted_data_types = ["spreadsheet"]
"#;
        let error = PluginManifest::from_str(toml).unwrap_err();
        assert!(error.to_string().contains("accepted_data_types"));
        assert!(error.to_string().contains("spreadsheet"));
    }

    #[test]
    fn test_reject_unknown_produces_data_type() {
        let toml = r#"
[plugin]
id = "com.example.bad-produces"
name = "Bad Produces"
version = "1.0.0"

[[tools]]
id = "bad-tool"
name_en = "Bad Tool"
description_en = "Bad"
entry = "bad_tool"
produces_data_type = "binary"
"#;
        let error = PluginManifest::from_str(toml).unwrap_err();
        assert!(error.to_string().contains("produces_data_type"));
    }

    #[test]
    fn test_parse_process_exec_permission() {
        let toml = r#"
[plugin]
id = "com.example.exec"
name = "Exec Plugin"
version = "1.0.0"

[permissions]
process_exec = true
pkg_install = true
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert!(manifest.permissions.process_exec);
        assert!(manifest.permissions.pkg_install);
        assert!(!manifest.permissions.config_read);
    }

    #[test]
    fn test_parse_inline_locales() {
        let toml = r#"
[plugin]
id = "com.example.i18n"
name = "i18n Plugin"
version = "1.0.0"

[locales.en]
greeting = "Hello"

[locales.zh]
greeting = "你好"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.locales.len(), 2);
        assert_eq!(manifest.locales["en"]["greeting"], "Hello");
        assert_eq!(manifest.locales["zh"]["greeting"], "你好");
    }

    #[test]
    fn test_default_permissions_all_false() {
        let toml = r#"
[plugin]
id = "com.example.minimal"
name = "Minimal"
version = "1.0.0"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert!(!manifest.permissions.config_read);
        assert!(!manifest.permissions.config_write);
        assert!(!manifest.permissions.env_read);
        assert!(!manifest.permissions.pkg_search);
        assert!(!manifest.permissions.pkg_install);
        assert!(!manifest.permissions.clipboard);
        assert!(!manifest.permissions.notification);
        assert!(!manifest.permissions.process_exec);
        assert!(manifest.permissions.fs_read.is_empty());
        assert!(manifest.permissions.fs_write.is_empty());
        assert!(manifest.permissions.http.is_empty());
    }

    #[test]
    fn test_reject_duplicate_tool_ids() {
        let toml = r#"
[plugin]
id = "test"
name = "Test"
version = "1.0.0"

[[tools]]
id = "tool1"
name_en = "Tool 1"
description_en = "Test"
entry = "func1"

[[tools]]
id = "tool1"
name_en = "Tool 1 Dupe"
description_en = "Test"
entry = "func2"
"#;
        assert!(PluginManifest::from_str(toml).is_err());
    }

    #[test]
    fn test_ui_mode_defaults_to_text() {
        let toml = r#"
[plugin]
id = "com.example.test"
name = "Test"
version = "1.0.0"

[[tools]]
id = "t1"
name_en = "Tool"
description_en = "Test"
entry = "fn1"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools[0].ui_mode, UiMode::Text);
    }

    #[test]
    fn test_ui_mode_declarative() {
        let toml = r#"
[plugin]
id = "com.example.decl"
name = "Declarative"
version = "1.0.0"

[[tools]]
id = "dash"
name_en = "Dashboard"
description_en = "Rich UI"
entry = "render_dash"
ui_mode = "declarative"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools[0].ui_mode, UiMode::Declarative);
    }

    #[test]
    fn test_ui_mode_iframe_requires_ui_section() {
        let toml = r#"
[plugin]
id = "com.example.iframe"
name = "Iframe"
version = "1.0.0"

[[tools]]
id = "view"
name_en = "View"
description_en = "Custom UI"
entry = "render_view"
ui_mode = "iframe"
"#;
        let result = PluginManifest::from_str(toml);
        assert!(result.is_err());
        let err = result.unwrap_err().to_string();
        assert!(err.contains("no [ui] section"));
    }

    #[test]
    fn test_ui_mode_iframe_with_ui_section_ok() {
        let toml = r#"
[plugin]
id = "com.example.iframe"
name = "Iframe"
version = "1.0.0"

[[tools]]
id = "view"
name_en = "View"
description_en = "Custom UI"
entry = "render_view"
ui_mode = "iframe"

[ui]
entry = "ui/index.html"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools[0].ui_mode, UiMode::Iframe);
        let ui = manifest.ui.unwrap();
        assert_eq!(ui.entry, "ui/index.html");
        assert_eq!(ui.width, 800);
        assert_eq!(ui.height, 600);
        assert!(ui.resizable);
    }

    #[test]
    fn test_ui_mode_iframe_empty_entry_rejected() {
        let toml = r#"
[plugin]
id = "com.example.iframe"
name = "Iframe"
version = "1.0.0"

[[tools]]
id = "view"
name_en = "View"
description_en = "Custom UI"
entry = "render_view"
ui_mode = "iframe"

[ui]
entry = ""
"#;
        let result = PluginManifest::from_str(toml);
        assert!(result.is_err());
        let err = result.unwrap_err().to_string();
        assert!(err.contains("[ui] entry is empty"));
    }

    #[test]
    fn test_ui_config_custom_dimensions() {
        let toml = r#"
[plugin]
id = "com.example.iframe"
name = "Iframe"
version = "1.0.0"

[[tools]]
id = "view"
name_en = "View"
description_en = "Custom UI"
entry = "render_view"
ui_mode = "iframe"

[ui]
entry = "ui/index.html"
width = 1024
height = 768
resizable = false
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        let ui = manifest.ui.unwrap();
        assert_eq!(ui.width, 1024);
        assert_eq!(ui.height, 768);
        assert!(!ui.resizable);
    }

    #[test]
    fn test_ui_section_without_iframe_tool_ok() {
        let toml = r#"
[plugin]
id = "com.example.mixed"
name = "Mixed"
version = "1.0.0"

[[tools]]
id = "text-tool"
name_en = "Text Tool"
description_en = "Normal"
entry = "text_fn"

[ui]
entry = "ui/index.html"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools[0].ui_mode, UiMode::Text);
        assert!(manifest.ui.is_some());
    }

    #[test]
    fn test_mixed_ui_modes() {
        let toml = r#"
[plugin]
id = "com.example.mixed"
name = "Mixed"
version = "1.0.0"

[[tools]]
id = "text-tool"
name_en = "Text Tool"
description_en = "Normal text"
entry = "text_fn"

[[tools]]
id = "rich-tool"
name_en = "Rich Tool"
description_en = "Declarative UI"
entry = "rich_fn"
ui_mode = "declarative"

[[tools]]
id = "custom-tool"
name_en = "Custom Tool"
description_en = "Custom UI"
entry = "custom_fn"
ui_mode = "iframe"

[ui]
entry = "ui/index.html"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.tools.len(), 3);
        assert_eq!(manifest.tools[0].ui_mode, UiMode::Text);
        assert_eq!(manifest.tools[1].ui_mode, UiMode::Declarative);
        assert_eq!(manifest.tools[2].ui_mode, UiMode::Iframe);
    }

    #[test]
    fn test_ui_mode_serialization() {
        assert_eq!(serde_json::to_string(&UiMode::Text).unwrap(), "\"text\"");
        assert_eq!(
            serde_json::to_string(&UiMode::Declarative).unwrap(),
            "\"declarative\""
        );
        assert_eq!(
            serde_json::to_string(&UiMode::Iframe).unwrap(),
            "\"iframe\""
        );
    }

    #[test]
    fn test_ui_mode_deserialization() {
        assert_eq!(
            serde_json::from_str::<UiMode>("\"text\"").unwrap(),
            UiMode::Text
        );
        assert_eq!(
            serde_json::from_str::<UiMode>("\"declarative\"").unwrap(),
            UiMode::Declarative
        );
        assert_eq!(
            serde_json::from_str::<UiMode>("\"iframe\"").unwrap(),
            UiMode::Iframe
        );
    }

    #[test]
    fn test_validate_compatible_cognia_versions() {
        let toml = r#"
[plugin]
id = "com.example.compat"
name = "Compat"
version = "1.0.0"
compatible_cognia_versions = ">=0.1.0, <1.0.0"
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(
            manifest.plugin.compatible_cognia_versions.as_deref(),
            Some(">=0.1.0, <1.0.0")
        );
    }

    #[test]
    fn test_reject_invalid_compatible_cognia_versions() {
        let toml = r#"
[plugin]
id = "com.example.compat"
name = "Compat"
version = "1.0.0"
compatible_cognia_versions = "not-a-range"
"#;
        let err = PluginManifest::from_str(toml).unwrap_err().to_string();
        assert!(err.contains("Invalid compatible_cognia_versions"));
    }

    #[test]
    fn test_listen_logs_accepts_supported_plugin_filter() {
        let toml = r#"
[plugin]
id = "com.example.logs"
name = "Logs"
version = "1.0.0"
listen_logs = ["plugin"]
"#;

        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.plugin.listen_logs, vec!["plugin"]);
    }

    #[test]
    fn test_listen_logs_rejects_empty_value() {
        let toml = r#"
[plugin]
id = "com.example.logs"
name = "Logs"
version = "1.0.0"
listen_logs = [""]
"#;

        let err = PluginManifest::from_str(toml).unwrap_err().to_string();
        assert!(err.contains("plugin.listen_logs must not contain empty values"));
    }

    #[test]
    fn test_activation_events_accepts_supported_forms() {
        let toml = r#"
[plugin]
id = "com.example.act"
name = "Act"
version = "1.0.0"
activation_events = ["*", "onStartupFinished", "onView:/toolbox", "onEvent:pkg_installed"]
"#;
        let manifest = PluginManifest::from_str(toml).unwrap();
        assert_eq!(manifest.plugin.activation_events.len(), 4);
    }

    #[test]
    fn test_activation_events_rejects_unsupported_and_duplicate() {
        let bad_prefix = r#"
[plugin]
id = "com.example.act"
name = "Act"
version = "1.0.0"
activation_events = ["onWhatever:x"]
"#;
        assert!(PluginManifest::from_str(bad_prefix)
            .unwrap_err()
            .to_string()
            .contains("unsupported event"));

        let empty_suffix = r#"
[plugin]
id = "com.example.act"
name = "Act"
version = "1.0.0"
activation_events = ["onCommand:"]
"#;
        assert!(PluginManifest::from_str(empty_suffix).is_err());

        let dup = r#"
[plugin]
id = "com.example.act"
name = "Act"
version = "1.0.0"
activation_events = ["onStartupFinished", "onStartupFinished"]
"#;
        assert!(PluginManifest::from_str(dup)
            .unwrap_err()
            .to_string()
            .contains("duplicate event"));
    }

    #[test]
    fn test_is_supported_activation_event() {
        assert!(is_supported_activation_event("*"));
        assert!(is_supported_activation_event("onStartupFinished"));
        assert!(is_supported_activation_event("onCommand:tool-1"));
        assert!(!is_supported_activation_event("onCommand:"));
        assert!(!is_supported_activation_event("onBogus:x"));
        assert!(!is_supported_activation_event("random"));
    }

    #[test]
    fn test_contributes_commands_parse_and_validate() {
        let ok = r#"
[plugin]
id = "com.example.contrib"
name = "Contrib"
version = "1.0.0"

[[tools]]
id = "fmt"
name_en = "Format"
description_en = "Format text"
category = "text"
entry = "fmt"

[[contributes.commands]]
id = "fmt.clipboard"
title_en = "Format from clipboard"
tool = "fmt"
args = { source = "clipboard" }
"#;
        let manifest = PluginManifest::from_str(ok).unwrap();
        assert_eq!(manifest.contributes.commands.len(), 1);
        assert_eq!(manifest.contributes.commands[0].tool, "fmt");

        let unknown_tool = r#"
[plugin]
id = "com.example.contrib"
name = "Contrib"
version = "1.0.0"

[[contributes.commands]]
id = "x"
title_en = "X"
tool = "does-not-exist"
"#;
        assert!(PluginManifest::from_str(unknown_tool)
            .unwrap_err()
            .to_string()
            .contains("references unknown tool"));
    }

    #[test]
    fn test_listen_logs_rejects_duplicate_value() {
        let toml = r#"
[plugin]
id = "com.example.logs"
name = "Logs"
version = "1.0.0"
listen_logs = ["plugin", "plugin"]
"#;

        let err = PluginManifest::from_str(toml).unwrap_err().to_string();
        assert!(err.contains("plugin.listen_logs contains duplicate filter 'plugin'"));
    }

    #[test]
    fn test_listen_logs_rejects_unsupported_value() {
        let toml = r#"
[plugin]
id = "com.example.logs"
name = "Logs"
version = "1.0.0"
listen_logs = ["launcher"]
"#;

        let err = PluginManifest::from_str(toml).unwrap_err().to_string();
        assert!(err.contains("plugin.listen_logs contains unsupported filter 'launcher'"));
    }

    #[test]
    fn test_reject_invalid_tool_contract_version() {
        let toml = r#"
[plugin]
id = "com.example.contract"
name = "Contract"
version = "1.0.0"
tool_contract_version = "v1"
"#;
        let err = PluginManifest::from_str(toml).unwrap_err().to_string();
        assert!(err.contains("Invalid tool_contract_version"));
    }
}
