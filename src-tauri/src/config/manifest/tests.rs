use super::*;
use indexmap::IndexMap;

#[test]
fn test_manifest_filename_constant() {
    assert_eq!(MANIFEST_FILENAME, "cognia.toml");
    assert_eq!(GLOBAL_MANIFEST_FILENAME, "cognia.global.toml");
}

#[test]
fn test_manifest_default() {
    let m = Manifest::default();
    assert!(m.project.name.is_none());
    assert!(m.project.version.is_none());
    assert!(m.project.description.is_none());
    assert!(m.environments.is_empty());
    assert!(m.packages.is_empty());
    assert!(m.custom_packages.is_empty());
    assert!(m.platforms.is_empty());
    assert!(m.profiles.is_empty());
    assert!(m.hooks.post_install.is_empty());
    assert!(m.hooks.pre_update.is_empty());
    assert!(m.hooks.post_update.is_empty());
    assert!(m.env.is_empty());
    assert!(m.meta.is_empty());
}

#[test]
fn test_env_config_parses_static_files_and_path() {
    let toml_src = r#"
[env]
NODE_ENV = "development"
DATABASE_URL = "postgres://localhost/dev"
_files = [".env", ".env.local"]
_path = ["./bin", "./node_modules/.bin"]
"#;
    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(manifest.env.vars.get("NODE_ENV").unwrap(), "development");
    assert_eq!(
        manifest.env.vars.get("DATABASE_URL").unwrap(),
        "postgres://localhost/dev"
    );
    assert_eq!(manifest.env.files, vec![".env", ".env.local"]);
    assert_eq!(manifest.env.path_add, vec!["./bin", "./node_modules/.bin"]);
    // Reserved keys must not leak into static vars.
    assert!(!manifest.env.vars.contains_key(ENV_FILES_KEY));
    assert!(!manifest.env.vars.contains_key(ENV_PATH_KEY));
}

#[test]
fn test_env_config_roundtrip_serialization() {
    let toml_src = r#"
[env]
FOO = "bar"
_files = [".env"]
_path = ["./bin"]
"#;
    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    let serialized = toml::to_string_pretty(&manifest).unwrap();
    let reparsed: Manifest = toml::from_str(&serialized).unwrap();
    assert_eq!(reparsed.env, manifest.env);
    assert_eq!(reparsed.env.vars.get("FOO").unwrap(), "bar");
    assert_eq!(reparsed.env.files, vec![".env"]);
    assert_eq!(reparsed.env.path_add, vec!["./bin"]);
}

#[test]
fn test_env_config_merge_layers() {
    let mut base = EnvConfig {
        vars: IndexMap::from([("A".to_string(), EnvVar::Set("1".to_string()))]),
        files: vec![".env".to_string()],
        path_add: vec!["./bin".to_string()],
    };
    let overlay = EnvConfig {
        vars: IndexMap::from([
            ("A".to_string(), EnvVar::Set("2".to_string())),
            ("B".to_string(), EnvVar::Set("3".to_string())),
        ]),
        files: vec![".env.local".to_string()],
        path_add: vec!["./tools".to_string()],
    };
    base.merge(&overlay);
    assert_eq!(base.vars.get("A").unwrap(), "2"); // overlay wins
    assert_eq!(base.vars.get("B").unwrap(), "3");
    assert_eq!(base.files, vec![".env", ".env.local"]); // concatenated
    assert_eq!(base.path_add, vec!["./bin", "./tools"]);
}

#[test]
fn test_env_config_parses_and_roundtrips_unset() {
    let toml_src = r#"
[env]
KEEP = "yes"
LEGACY_FLAG = false
QUOTED_FALSE = "false"
"#;
    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(manifest.env.vars.get("KEEP").unwrap(), "yes");
    // Bare `false` unsets; quoted `"false"` stays a literal string value.
    assert_eq!(manifest.env.vars.get("LEGACY_FLAG").unwrap(), &EnvVar::Unset);
    assert_eq!(manifest.env.vars.get("QUOTED_FALSE").unwrap(), "false");

    // Round-trip preserves the unset directive and declaration order.
    let serialized = toml::to_string_pretty(&manifest).unwrap();
    let reparsed: Manifest = toml::from_str(&serialized).unwrap();
    assert_eq!(reparsed.env, manifest.env);
    assert_eq!(reparsed.env.vars.get("LEGACY_FLAG").unwrap(), &EnvVar::Unset);
    let order: Vec<&String> = reparsed.env.vars.keys().collect();
    assert_eq!(order, vec!["KEEP", "LEGACY_FLAG", "QUOTED_FALSE"]);
}

#[test]
fn test_alias_parses_and_affects_config_hash() {
    let toml_src = r#"
[alias.node]
my-lts = "20"
prod = "^18"
"#;
    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(
        manifest.alias.get("node").unwrap().get("my-lts").unwrap(),
        "20"
    );
    assert_eq!(
        manifest
            .get_effective_aliases()
            .get("node")
            .unwrap()
            .get("prod")
            .unwrap(),
        "^18"
    );

    // Aliases participate in the config hash (an alias edit is lockfile drift).
    assert_ne!(Manifest::default().config_hash(), manifest.config_hash());

    // Round-trips losslessly.
    let serialized = toml::to_string_pretty(&manifest).unwrap();
    let reparsed: Manifest = toml::from_str(&serialized).unwrap();
    assert_eq!(reparsed.alias, manifest.alias);
}

#[test]
fn test_get_effective_env_platform_and_profile_layering() {
    let toml_src = r#"
[env]
BASE = "base"
SHARED = "from-base"

[platforms.windows.env]
SHARED = "from-platform"
WIN = "yes"

[profiles.ci.env]
SHARED = "from-profile"
CI = "true"
"#;
    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    let effective = manifest.get_effective_env("windows", Some("ci"));
    assert_eq!(effective.vars.get("BASE").unwrap(), "base");
    assert_eq!(effective.vars.get("WIN").unwrap(), "yes");
    assert_eq!(effective.vars.get("CI").unwrap(), "true");
    // profile layer is applied last and wins.
    assert_eq!(effective.vars.get("SHARED").unwrap(), "from-profile");
}

#[test]
fn test_project_info_default() {
    let p = ProjectInfo::default();
    assert!(p.name.is_none());
    assert!(p.version.is_none());
    assert!(p.description.is_none());
}

#[test]
fn test_platform_override_default() {
    let po = PlatformOverride::default();
    assert!(po.environments.is_empty());
    assert!(po.packages.is_empty());
}

#[test]
fn test_profile_config_default() {
    let pc = ProfileConfig::default();
    assert!(pc.packages.is_empty());
}

#[test]
fn test_hooks_config_default() {
    let hc = HooksConfig::default();
    assert!(hc.post_install.is_empty());
    assert!(hc.pre_update.is_empty());
    assert!(hc.post_update.is_empty());
}

#[test]
fn test_parse_simple_manifest() {
    // TOML: top-level keys (packages) must precede table headers.
    let toml_src = r#"
packages = [
  "git",
  { name = "docker", optional = true },
]

[project]
name = "test-project"
version = "1.0.0"

[environments]
node = { version = ">=18.0.0" }
python = { version = "~3.11" }
"#;

    let manifest: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(manifest.project.name, Some("test-project".to_string()));
    assert_eq!(manifest.project.version, Some("1.0.0".to_string()));
    assert_eq!(manifest.environments.len(), 2);
    assert_eq!(manifest.packages.len(), 2);
    assert_eq!(manifest.manifest_version, 1);
}

/// The legacy cognia.toml schema (plain-string environments, string-array
/// packages) must keep parsing after the rich-schema unification.
#[test]
fn test_parse_legacy_cognia_toml_schema() {
    let legacy = r#"
packages = ["typescript", "eslint"]

[project]
name = "legacy-project"
version = "0.1.0"

[environments]
node = "20"
python = "3.12"
"#;

    let m: Manifest = toml::from_str(legacy).unwrap();
    assert_eq!(m.project.name, Some("legacy-project".to_string()));
    assert_eq!(m.get_environment_version("node"), Some("20"));
    assert_eq!(m.get_environment_version("python"), Some("3.12"));
    assert_eq!(m.packages.len(), 2);
    assert_eq!(m.packages[0].name(), "typescript");
    assert!(m.packages[0].version().is_none());
}

#[test]
fn test_parse_full_manifest() {
    let toml_src = r#"
manifest_version = 1
packages = [
  "git",
  { name = "docker", version = ">=24.0", provider = "brew", optional = true, platforms = ["macos", "linux"] },
]

[project]
name = "full-project"
version = "2.0.0"
description = "A full test project"

[environments]
node = { version = "20.0.0", provider = "nvm", components = ["npm"], targets = ["x86_64"] }
rust = { version = "1.75.0" }

[[custom_packages]]
name = "mytool"
version = "1.0.0"
binaries = ["mytool"]
post_install = ["chmod +x mytool"]

[custom_packages.source]
github = "owner/mytool"
asset_pattern = "mytool-*-linux.tar.gz"

[custom_packages.checksum]
sha256 = "abc123"

[platforms.windows]
packages = [{ name = "winget-tool", provider = "winget" }]

[profiles.ci]
packages = ["lint-tool"]

[hooks]
post_install = [{ run = "echo done", platforms = ["linux"] }]
pre_update = [{ run = "echo pre" }]
post_update = [{ run = "echo post" }]
"#;

    let m: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(m.project.name, Some("full-project".to_string()));
    assert_eq!(
        m.project.description,
        Some("A full test project".to_string())
    );
    assert_eq!(m.environments.len(), 2);

    let node = m.environments.get("node").unwrap();
    assert_eq!(node.version, "20.0.0");
    assert_eq!(node.provider, Some("nvm".to_string()));
    assert_eq!(node.components, vec!["npm".to_string()]);
    assert_eq!(node.targets, vec!["x86_64".to_string()]);

    assert_eq!(m.packages.len(), 2);
    assert_eq!(m.custom_packages.len(), 1);
    assert_eq!(m.custom_packages[0].name, "mytool");
    assert_eq!(
        m.custom_packages[0].source.github,
        Some("owner/mytool".to_string())
    );
    assert_eq!(m.custom_packages[0].binaries, vec!["mytool".to_string()]);
    assert_eq!(
        m.custom_packages[0].checksum.as_ref().unwrap().sha256,
        Some("abc123".to_string())
    );
    assert_eq!(
        m.custom_packages[0].post_install,
        vec!["chmod +x mytool".to_string()]
    );

    assert_eq!(m.platforms.len(), 1);
    assert_eq!(m.platforms.get("windows").unwrap().packages.len(), 1);

    assert_eq!(m.profiles.len(), 1);
    assert_eq!(m.profiles.get("ci").unwrap().packages.len(), 1);

    assert_eq!(m.hooks.post_install.len(), 1);
    assert_eq!(m.hooks.post_install[0].run, "echo done");
    assert_eq!(m.hooks.post_install[0].platforms, vec!["linux".to_string()]);
    assert_eq!(m.hooks.pre_update.len(), 1);
    assert_eq!(m.hooks.post_update.len(), 1);
}

#[test]
fn test_parse_empty_manifest() {
    let m: Manifest = toml::from_str("").unwrap();
    assert!(m.project.name.is_none());
    assert!(m.environments.is_empty());
    assert!(m.packages.is_empty());
    assert_eq!(m.manifest_version, 1);
}

#[test]
fn test_get_environment_version_found() {
    let toml_src = r#"
[environments]
node = "20.0.0"
python = { version = "3.12" }
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(m.get_environment_version("node"), Some("20.0.0"));
    assert_eq!(m.get_environment_version("python"), Some("3.12"));
}

#[test]
fn test_get_environment_version_not_found() {
    let m = Manifest::default();
    assert_eq!(m.get_environment_version("node"), None);
    assert_eq!(m.get_environment_version(""), None);
}

#[test]
fn test_get_effective_packages_base_only() {
    let toml_src = r#"
packages = ["git", { name = "docker", optional = true }]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    let pkgs = m.get_effective_packages("linux", None);
    assert_eq!(pkgs.len(), 2);
}

#[test]
fn test_get_effective_packages_with_platform() {
    let toml_src = r#"
packages = ["git"]

[platforms.windows]
packages = ["winget-tool"]

[platforms.linux]
packages = ["apt-tool", "snap-tool"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();

    let linux_pkgs = m.get_effective_packages("linux", None);
    assert_eq!(linux_pkgs.len(), 3); // git + apt-tool + snap-tool

    let win_pkgs = m.get_effective_packages("windows", None);
    assert_eq!(win_pkgs.len(), 2); // git + winget-tool

    let mac_pkgs = m.get_effective_packages("macos", None);
    assert_eq!(mac_pkgs.len(), 1); // git only
}

#[test]
fn test_get_effective_packages_with_profile() {
    let toml_src = r#"
packages = ["git"]

[profiles.ci]
packages = ["lint-tool"]

[profiles.dev]
packages = ["debug-tool", "test-tool"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();

    let ci_pkgs = m.get_effective_packages("linux", Some("ci"));
    assert_eq!(ci_pkgs.len(), 2); // git + lint-tool

    let dev_pkgs = m.get_effective_packages("linux", Some("dev"));
    assert_eq!(dev_pkgs.len(), 3); // git + debug-tool + test-tool

    let no_profile = m.get_effective_packages("linux", Some("nonexistent"));
    assert_eq!(no_profile.len(), 1); // git only
}

#[test]
fn test_get_effective_packages_with_both() {
    let toml_src = r#"
packages = ["git"]

[platforms.linux]
packages = ["apt-tool"]

[profiles.ci]
packages = ["lint-tool"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    let pkgs = m.get_effective_packages("linux", Some("ci"));
    assert_eq!(pkgs.len(), 3); // git + apt-tool + lint-tool
}

#[test]
fn test_get_effective_environments_merges_platform_and_profile() {
    let toml_src = r#"
[environments]
node = "20.0.0"
python = "3.11"

[platforms.linux.environments]
python = "3.12"
go = "1.22"

[profiles.ci.environments]
node = "22.0.0"
rust = "1.78"
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();

    // Base only (no overlay matches).
    let base = m.get_effective_environments("windows", None);
    assert_eq!(base.len(), 2);
    assert_eq!(base.get("node").map(|s| s.version.as_str()), Some("20.0.0"));

    // Platform overlay overrides python, adds go.
    let linux = m.get_effective_environments("linux", None);
    assert_eq!(linux.len(), 3);
    assert_eq!(linux.get("python").map(|s| s.version.as_str()), Some("3.12"));
    assert_eq!(linux.get("go").map(|s| s.version.as_str()), Some("1.22"));

    // Profile overlay wins over base AND platform (last layer).
    let linux_ci = m.get_effective_environments("linux", Some("ci"));
    assert_eq!(linux_ci.len(), 4);
    assert_eq!(
        linux_ci.get("node").map(|s| s.version.as_str()),
        Some("22.0.0")
    );
    assert_eq!(
        linux_ci.get("rust").map(|s| s.version.as_str()),
        Some("1.78")
    );

    // Unknown profile falls back gracefully.
    let unknown = m.get_effective_environments("linux", Some("nonexistent"));
    assert_eq!(unknown.len(), 3);
}

#[test]
fn test_platform_skipped_environments_reports_other_overlays() {
    let toml_src = r#"
[environments]
node = "20.0.0"

[platforms.linux.environments]
go = "1.22"

[platforms.windows.environments]
dotnet = "8.0"
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();

    let skipped_on_linux = m.platform_skipped_environments("linux");
    assert_eq!(skipped_on_linux, vec!["dotnet@8.0 (windows only)"]);

    let skipped_on_windows = m.platform_skipped_environments("windows");
    assert_eq!(skipped_on_windows, vec!["go@1.22 (linux only)"]);

    // An env present in both the current overlay and another is not skipped.
    let toml_src_shared = r#"
[platforms.linux.environments]
go = "1.22"

[platforms.windows.environments]
go = "1.22"
"#;
    let shared: Manifest = toml::from_str(toml_src_shared).unwrap();
    assert!(shared.platform_skipped_environments("linux").is_empty());
}

#[test]
fn test_config_hash_stable_across_reserialization_and_ordering() {
    let toml_src = r#"
packages = ["git", { name = "ripgrep", provider = "cargo", version = "14.1.0" }]

[project]
name = "my-project"

[environments]
node = "20.0.0"

[profiles.ci]
packages = ["lint-tool"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    let hash = m.config_hash();
    assert_eq!(hash.len(), 64);

    // Re-serialization (formatting) does not change the hash.
    let reserialized = toml::to_string_pretty(&m).unwrap();
    let reparsed: Manifest = toml::from_str(&reserialized).unwrap();
    assert_eq!(reparsed.config_hash(), hash);

    // Package declaration order is not semantic.
    let reordered = r#"
packages = [{ name = "ripgrep", provider = "cargo", version = "14.1.0" }, "git"]

[project]
name = "my-project"

[environments]
node = "20.0.0"

[profiles.ci]
packages = ["lint-tool"]
"#;
    let r: Manifest = toml::from_str(reordered).unwrap();
    assert_eq!(r.config_hash(), hash);
}

#[test]
fn test_config_hash_ignores_project_and_meta() {
    let base: Manifest = toml::from_str(r#"packages = ["git"]"#).unwrap();
    let mut renamed = base.clone();
    renamed.project.name = Some("other-name".to_string());
    renamed.meta.bookmarks = vec!["npm:typescript".to_string()];
    assert_eq!(base.config_hash(), renamed.config_hash());
}

#[test]
fn test_config_hash_sensitive_to_semantic_changes() {
    let base: Manifest = toml::from_str(r#"packages = ["git"]"#).unwrap();
    let base_hash = base.config_hash();

    // Version pin change.
    let pinned: Manifest =
        toml::from_str(r#"packages = [{ name = "git", version = "2.43.0" }]"#).unwrap();
    assert_ne!(pinned.config_hash(), base_hash);

    // Environment change.
    let with_env: Manifest = toml::from_str(
        r#"
packages = ["git"]
[environments]
node = "20.0.0"
"#,
    )
    .unwrap();
    assert_ne!(with_env.config_hash(), base_hash);

    // Custom package checksum change.
    let custom_a: Manifest = toml::from_str(
        r#"
packages = ["git"]
[[custom_packages]]
name = "tool"
source = { github = "owner/repo" }
checksum = { sha256 = "aaa" }
"#,
    )
    .unwrap();
    let custom_b: Manifest = toml::from_str(
        r#"
packages = ["git"]
[[custom_packages]]
name = "tool"
source = { github = "owner/repo" }
checksum = { sha256 = "bbb" }
"#,
    )
    .unwrap();
    assert_ne!(custom_a.config_hash(), custom_b.config_hash());

    // Platform overlay change.
    let with_overlay: Manifest = toml::from_str(
        r#"
packages = ["git"]
[platforms.linux]
packages = ["apt-tool"]
"#,
    )
    .unwrap();
    assert_ne!(with_overlay.config_hash(), base_hash);
}

#[test]
fn test_profile_environments_parse_and_default_empty() {
    let toml_src = r#"
[profiles.dev]
packages = ["debug-tool"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    let dev = m.profiles.get("dev").unwrap();
    assert!(dev.environments.is_empty());
    assert_eq!(dev.packages.len(), 1);
}

#[test]
fn test_package_dep_methods() {
    let simple = PackageDep::Simple("git".to_string());
    assert_eq!(simple.name(), "git");
    assert!(simple.version().is_none());
    assert!(!simple.is_optional());
    assert!(simple.provider().is_none());

    let detailed = PackageDep::Detailed(DetailedPackageDep {
        name: "docker".to_string(),
        version: Some(">=20.0".to_string()),
        provider: Some("brew".to_string()),
        optional: true,
        platforms: vec!["macos".to_string()],
    });
    assert_eq!(detailed.name(), "docker");
    assert_eq!(detailed.version(), Some(">=20.0"));
    assert_eq!(detailed.provider(), Some("brew"));
    assert!(detailed.is_optional());
    assert!(detailed.supports_platform("macos"));
    assert!(!detailed.supports_platform("windows"));
}

#[test]
fn test_package_dep_provider_simple_none() {
    let simple = PackageDep::Simple("curl".to_string());
    assert!(simple.provider().is_none());
}

#[test]
fn test_package_dep_provider_detailed_none() {
    let detailed = PackageDep::Detailed(DetailedPackageDep {
        name: "curl".to_string(),
        version: None,
        provider: None,
        optional: false,
        platforms: vec![],
    });
    assert!(detailed.provider().is_none());
    assert!(detailed.version().is_none());
    assert!(!detailed.is_optional());
}

#[test]
fn test_package_dep_supports_platform_empty_platforms() {
    let detailed = PackageDep::Detailed(DetailedPackageDep {
        name: "tool".to_string(),
        version: None,
        provider: None,
        optional: false,
        platforms: vec![],
    });
    assert!(detailed.supports_platform("linux"));
    assert!(detailed.supports_platform("windows"));
    assert!(detailed.supports_platform("macos"));
}

#[test]
fn test_package_dep_simple_always_supports_platform() {
    let simple = PackageDep::Simple("git".to_string());
    assert!(simple.supports_platform("linux"));
    assert!(simple.supports_platform("windows"));
    assert!(simple.supports_platform("anything"));
}

#[test]
fn test_serialize_deserialize_roundtrip() {
    let toml_src = r#"
packages = [
  "git",
  { name = "docker", version = "24.0", provider = "brew", optional = true, platforms = ["macos"] },
]

[project]
name = "roundtrip-test"
version = "1.0.0"

[environments]
node = "20.0.0"
"#;
    let original: Manifest = toml::from_str(toml_src).unwrap();
    let serialized = toml::to_string_pretty(&original).unwrap();
    let parsed: Manifest = toml::from_str(&serialized).unwrap();

    assert_eq!(parsed.project.name, Some("roundtrip-test".to_string()));
    assert_eq!(parsed.environments.len(), 1);
    assert_eq!(parsed.packages.len(), 2);
    assert_eq!(parsed.get_environment_version("node"), Some("20.0.0"));

    // Mixed Simple/Detailed entries survive the roundtrip losslessly.
    assert_eq!(parsed.packages[0].name(), "git");
    assert!(matches!(parsed.packages[0], PackageDep::Simple(_)));
    assert_eq!(parsed.packages[1].name(), "docker");
    assert_eq!(parsed.packages[1].version(), Some("24.0"));
}

#[test]
fn test_environment_spec_serializes_plain_string_when_minimal() {
    let mut m = Manifest::default();
    m.environments.insert(
        "node".to_string(),
        EnvironmentSpec {
            version: "20.11.0".to_string(),
            provider: None,
            components: Vec::new(),
            targets: Vec::new(),
        },
    );
    let serialized = toml::to_string_pretty(&m).unwrap();
    assert!(
        serialized.contains(r#"node = "20.11.0""#),
        "minimal env specs should serialize as plain strings, got:\n{}",
        serialized
    );
}

#[test]
fn test_meta_bookmarks_roundtrip() {
    let toml_src = r#"
packages = ["git"]

[meta]
bookmarks = ["npm:typescript"]
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(m.meta.bookmarks, vec!["npm:typescript".to_string()]);

    let serialized = toml::to_string_pretty(&m).unwrap();
    let parsed: Manifest = toml::from_str(&serialized).unwrap();
    assert_eq!(parsed.meta.bookmarks, vec!["npm:typescript".to_string()]);
}

#[test]
fn test_custom_package_source_fields() {
    let toml_src = r#"
[[custom_packages]]
name = "tool-a"

[custom_packages.source]
github = "owner/tool-a"
asset_pattern = "tool-a-*.tar.gz"

[[custom_packages]]
name = "tool-b"

[custom_packages.source]
url = "https://example.com/tool-b.zip"
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    assert_eq!(m.custom_packages.len(), 2);

    let a = &m.custom_packages[0];
    assert_eq!(a.source.github, Some("owner/tool-a".to_string()));
    assert_eq!(a.source.asset_pattern, Some("tool-a-*.tar.gz".to_string()));
    assert!(a.source.url.is_none());

    let b = &m.custom_packages[1];
    assert!(b.source.github.is_none());
    assert_eq!(
        b.source.url,
        Some("https://example.com/tool-b.zip".to_string())
    );
}

#[test]
fn test_environment_spec_defaults() {
    let toml_src = r#"
[environments]
node = { version = "20.0.0" }
"#;
    let m: Manifest = toml::from_str(toml_src).unwrap();
    let node = m.environments.get("node").unwrap();
    assert_eq!(node.version, "20.0.0");
    assert!(node.provider.is_none());
    assert!(node.components.is_empty());
    assert!(node.targets.is_empty());
}
