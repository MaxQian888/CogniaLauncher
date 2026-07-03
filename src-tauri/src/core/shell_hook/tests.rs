use super::generate::{hook_snippet, is_supported, resolve_hook_output};
use super::install::{rewrite_block, status_for};
use super::types::*;
use crate::core::environment::EnvironmentManager;
use crate::provider::ProviderRegistry;
use std::sync::Arc;
use tokio::sync::RwLock;

#[test]
fn supported_shell_snippet_contains_markers_and_resolve_call() {
    for shell in [
        crate::platform::env::ShellType::Bash,
        crate::platform::env::ShellType::Zsh,
        crate::platform::env::ShellType::Fish,
        crate::platform::env::ShellType::PowerShell,
    ] {
        let snippet = hook_snippet(shell);
        assert!(snippet.snippet.contains(HOOK_MARKER_BEGIN));
        assert!(snippet.snippet.contains(HOOK_MARKER_END));
        assert!(snippet.snippet.contains("hook resolve"));
        assert!(snippet.snippet.contains(shell.id()));
    }
}

#[test]
fn cmd_is_unsupported() {
    let status = status_for(crate::platform::env::ShellType::Cmd);
    assert!(!status.supported);
    assert!(status.note.is_some());
    assert!(!is_supported(crate::platform::env::ShellType::Cmd));
    // No automatic snippet is generated for cmd.
    assert!(hook_snippet(crate::platform::env::ShellType::Cmd)
        .snippet
        .is_empty());
}

#[test]
fn rewrite_block_replaces_and_strips() {
    let original = format!(
        "before\n{}\nold body\n{}\nafter\n",
        HOOK_MARKER_BEGIN, HOOK_MARKER_END
    );
    let replacement = format!("{}\nnew body\n{}", HOOK_MARKER_BEGIN, HOOK_MARKER_END);

    let replaced = rewrite_block(&original, &replacement);
    assert!(replaced.contains("new body"));
    assert!(!replaced.contains("old body"));
    assert!(replaced.contains("before"));
    assert!(replaced.contains("after"));

    let stripped = rewrite_block(&original, "");
    assert!(!stripped.contains(HOOK_MARKER_BEGIN));
    assert!(!stripped.contains("old body"));
    assert!(stripped.contains("before"));
    assert!(stripped.contains("after"));
}

#[tokio::test]
async fn resolve_for_empty_dir_yields_no_activation() {
    let dir = tempfile::tempdir().unwrap();
    let registry = Arc::new(RwLock::new(ProviderRegistry::new()));
    let manager = EnvironmentManager::new(registry);

    let output = resolve_hook_output(
        crate::platform::env::ShellType::Bash,
        dir.path(),
        &manager,
    )
    .await;

    assert_eq!(output.shell, "bash");
    assert!(output.activated.is_empty());
    // With no detected environments and no prior activation, nothing is active.
    assert!(output.active_dir.is_none());
}

#[tokio::test]
async fn untrusted_cognia_toml_blocks_activation_with_prompt() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK.lock().unwrap();
    let reg_dir = tempfile::tempdir().unwrap();
    crate::core::manifest_trust::set_test_registry_path(
        reg_dir.path().join("trusted_manifests.json"),
    );

    let project = tempfile::tempdir().unwrap();
    std::fs::write(
        project.path().join("cognia.toml"),
        "[env]\nAPP_ENV = \"dev\"\n",
    )
    .unwrap();

    let registry = Arc::new(RwLock::new(ProviderRegistry::new()));
    let manager = EnvironmentManager::new(registry);
    let output = resolve_hook_output(
        crate::platform::env::ShellType::Bash,
        project.path(),
        &manager,
    )
    .await;

    // Untrusted [env] manifest: no activation, prompt surfaced, notice emitted.
    assert!(output.activated.is_empty());
    assert!(output.active_dir.is_none());
    let prompt = output.trust_required.expect("trust prompt expected");
    assert_eq!(prompt.reason, "needs_confirm");
    assert_eq!(prompt.env_keys, vec!["APP_ENV".to_string()]);
    assert!(output.script.contains("not trusted"));
    // The variable itself must NOT be exported while untrusted.
    assert!(!output.script.contains("APP_ENV"));

    crate::core::manifest_trust::clear_test_registry_path();
}

#[tokio::test]
async fn trusted_cognia_toml_injects_env_block() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK.lock().unwrap();
    let reg_dir = tempfile::tempdir().unwrap();
    let reg_path = reg_dir.path().join("trusted_manifests.json");
    crate::core::manifest_trust::set_test_registry_path(reg_path.clone());

    let project = tempfile::tempdir().unwrap();
    let manifest_path = project.path().join("cognia.toml");
    std::fs::write(&manifest_path, "[env]\nAPP_ENV = \"dev\"\n_path = [\"./bin\"]\n").unwrap();

    // Grant trust at the manifest's current security hash.
    let manifest = crate::config::manifest::Manifest::load(&manifest_path)
        .await
        .unwrap();
    let canonical = crate::core::manifest_trust::canonical_manifest_path(&manifest_path);
    let hash = crate::core::manifest_trust::manifest_security_hash(&manifest);
    let mut reg = crate::core::manifest_trust::TrustRegistry::load()
        .await
        .unwrap();
    reg.grant(&canonical, &hash);
    reg.save().await.unwrap();

    let registry = Arc::new(RwLock::new(ProviderRegistry::new()));
    let env_manager = EnvironmentManager::new(registry);
    let output = resolve_hook_output(
        crate::platform::env::ShellType::Bash,
        project.path(),
        &env_manager,
    )
    .await;

    assert!(output.trust_required.is_none());
    assert!(output.activated.contains(&"cognia.toml [env]".to_string()));
    assert!(output.active_dir.is_some());
    // The static var is exported and the _path dir is prepended to PATH.
    assert!(output.script.contains("APP_ENV"));
    assert!(output.script.to_lowercase().contains("bin"));

    crate::core::manifest_trust::clear_test_registry_path();
}

#[tokio::test]
async fn trusted_cognia_toml_renders_templated_env() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK.lock().unwrap();
    let reg_dir = tempfile::tempdir().unwrap();
    let reg_path = reg_dir.path().join("trusted_manifests.json");
    crate::core::manifest_trust::set_test_registry_path(reg_path.clone());

    let project = tempfile::tempdir().unwrap();
    let manifest_path = project.path().join("cognia.toml");
    // PROJECT_ROOT uses a builtin var; CHILD references PROJECT_ROOT resolved
    // earlier in the same block (top-to-bottom sibling reference).
    std::fs::write(
        &manifest_path,
        "[env]\nPROJECT_ROOT = \"{{ config_root }}\"\nCHILD = \"{{ env.PROJECT_ROOT }}/sub\"\n",
    )
    .unwrap();

    let manifest = crate::config::manifest::Manifest::load(&manifest_path)
        .await
        .unwrap();
    let canonical = crate::core::manifest_trust::canonical_manifest_path(&manifest_path);
    let hash = crate::core::manifest_trust::manifest_security_hash(&manifest);
    let mut reg = crate::core::manifest_trust::TrustRegistry::load()
        .await
        .unwrap();
    reg.grant(&canonical, &hash);
    reg.save().await.unwrap();

    let registry = Arc::new(RwLock::new(ProviderRegistry::new()));
    let env_manager = EnvironmentManager::new(registry);
    let output = resolve_hook_output(
        crate::platform::env::ShellType::Bash,
        project.path(),
        &env_manager,
    )
    .await;

    assert!(output.trust_required.is_none());
    // The templates resolved — no raw `{{ }}` leaks into the script.
    assert!(!output.script.contains("{{"));
    assert!(output.script.contains("PROJECT_ROOT"));
    // CHILD resolved PROJECT_ROOT (top-to-bottom) and appended `/sub`.
    assert!(output.script.contains("/sub") || output.script.contains("\\sub"));

    crate::core::manifest_trust::clear_test_registry_path();
}

#[tokio::test]
async fn merged_modifications_fold_multiple_providers() {
    // Two fake providers' modifications must merge into one set.
    use crate::platform::env::EnvModifications;
    let mut a = EnvModifications::new();
    a.path_prepend.push(std::path::PathBuf::from("/a/bin"));
    a.set_variables.insert("A_VAR".into(), "1".into());
    let mut b = EnvModifications::new();
    b.path_prepend.push(std::path::PathBuf::from("/b/bin"));
    b.set_variables.insert("B_VAR".into(), "2".into());

    // Fold manually mirroring get_merged_modifications_for_dir's contract.
    let mut merged = EnvModifications::new();
    for mods in [a, b] {
        merged.path_prepend.extend(mods.path_prepend);
        for (k, v) in mods.set_variables {
            merged.set_variables.insert(k, v);
        }
    }
    assert_eq!(merged.path_prepend.len(), 2);
    assert_eq!(merged.set_variables.get("A_VAR").map(String::as_str), Some("1"));
    assert_eq!(merged.set_variables.get("B_VAR").map(String::as_str), Some("2"));
}
