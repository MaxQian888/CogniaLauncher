use super::*;
use crate::core::environment::EnvironmentManager;
use crate::provider::ProviderRegistry;
use std::path::Path;
use std::sync::{Arc, Mutex};
use tokio::sync::RwLock;

fn manager() -> EnvironmentManager {
    EnvironmentManager::new(Arc::new(RwLock::new(ProviderRegistry::new())))
}

/// Sink capturing events for assertions.
fn capture_sink() -> (TaskEventSink, Arc<Mutex<Vec<TaskEvent>>>) {
    let events: Arc<Mutex<Vec<TaskEvent>>> = Arc::new(Mutex::new(Vec::new()));
    let clone = events.clone();
    let sink: TaskEventSink = Arc::new(move |event| {
        clone.lock().unwrap().push(event);
    });
    (sink, events)
}

/// Grant trust for a manifest file at its current security hash.
async fn grant_trust(manifest_path: &Path) {
    let manifest = crate::config::manifest::Manifest::load(manifest_path)
        .await
        .unwrap();
    let mut registry = crate::core::manifest_trust::TrustRegistry::load()
        .await
        .unwrap();
    registry.grant(
        &crate::core::manifest_trust::canonical_manifest_path(manifest_path),
        &crate::core::manifest_trust::manifest_security_hash(&manifest),
    );
    registry.save().await.unwrap();
}

/// Isolate the trust registry + session store for a test body.
fn isolate(state_dir: &Path) {
    crate::core::manifest_trust::set_test_registry_path(state_dir.join("trusted_manifests.json"));
    crate::core::session_pin::set_test_store_path(state_dir.join("session_pins.json"));
}

fn deisolate() {
    crate::core::manifest_trust::clear_test_registry_path();
    crate::core::session_pin::clear_test_store_path();
}

fn ok_cmd(marker: &str) -> String {
    if cfg!(windows) {
        format!("cmd /C echo {}", marker)
    } else {
        format!("echo {}", marker)
    }
}

fn fail_cmd() -> &'static str {
    if cfg!(windows) {
        "cmd /C exit 3"
    } else {
        "sh -c 'exit 3'"
    }
}

#[tokio::test]
async fn collect_merges_layers_and_prefers_table_over_file_task() {
    let root = tempfile::tempdir().unwrap();
    let child = root.path().join("app");
    std::fs::create_dir_all(&child).unwrap();
    std::fs::write(
        root.path().join("cognia.toml"),
        "[tasks]\nshared = \"echo parent\"\nparent-only = \"echo p\"\n",
    )
    .unwrap();
    std::fs::write(
        child.join("cognia.toml"),
        "[tasks]\nshared = \"echo child\"\n",
    )
    .unwrap();
    // A file task in the child whose name clashes with a table task: the
    // table wins within a layer.
    let task_dir = child.join("cognia-tasks");
    std::fs::create_dir_all(&task_dir).unwrap();
    std::fs::write(task_dir.join("shared.ps1"), "Write-Host file\n").unwrap();
    std::fs::write(task_dir.join("filetask.ps1"), "Write-Host hi\n").unwrap();

    let tasks = collect_tasks(&child).await.unwrap();
    let shared = tasks.iter().find(|t| t.name == "shared").unwrap();
    assert!(!shared.file_task, "table task must beat the file task");
    assert_eq!(shared.config.run, vec!["echo child".to_string()]);
    assert!(tasks.iter().any(|t| t.name == "parent-only"));
    assert!(tasks.iter().any(|t| t.name == "filetask" && t.file_task));
}

#[tokio::test]
async fn run_respects_depends_order_and_reports() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let state = tempfile::tempdir().unwrap();
    isolate(state.path());

    let project = tempfile::tempdir().unwrap();
    let manifest_path = project.path().join("cognia.toml");
    std::fs::write(
        &manifest_path,
        format!(
            "[tasks]\nfirst = \"{}\"\nsecond = {{ run = \"{}\", depends = [\"first\"] }}\n",
            ok_cmd("ONE"),
            ok_cmd("TWO")
        ),
    )
    .unwrap();
    grant_trust(&manifest_path).await;

    let (sink, events) = capture_sink();
    let report = run_tasks(
        project.path(),
        &["second".to_string()],
        TaskRunOptions::default(),
        &manager(),
        sink,
    )
    .await
    .unwrap();

    assert!(report.trust_required.is_none());
    assert!(!report.failed);
    assert_eq!(report.outcomes.len(), 2);
    assert!(report
        .outcomes
        .iter()
        .all(|o| matches!(o.status, TaskStatus::Succeeded)));

    // `first` must START before `second` (dependency ordering).
    let events = events.lock().unwrap();
    let start_index = |name: &str| {
        events
            .iter()
            .position(|e| matches!(e, TaskEvent::TaskStarted { name: n, .. } if n == name))
            .unwrap()
    };
    assert!(start_index("first") < start_index("second"));
    // Output lines flowed through the sink.
    assert!(events.iter().any(
        |e| matches!(e, TaskEvent::OutputLine { line, .. } if line.contains("ONE"))
    ));

    deisolate();
}

#[tokio::test]
async fn failed_dependency_skips_dependents() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let state = tempfile::tempdir().unwrap();
    isolate(state.path());

    let project = tempfile::tempdir().unwrap();
    let manifest_path = project.path().join("cognia.toml");
    std::fs::write(
        &manifest_path,
        format!(
            "[tasks]\nbroken = \"{}\"\nafter = {{ run = \"{}\", depends = [\"broken\"] }}\n",
            fail_cmd(),
            ok_cmd("NEVER")
        ),
    )
    .unwrap();
    grant_trust(&manifest_path).await;

    let (sink, _events) = capture_sink();
    let report = run_tasks(
        project.path(),
        &["after".to_string()],
        TaskRunOptions::default(),
        &manager(),
        sink,
    )
    .await
    .unwrap();

    assert!(report.failed);
    let broken = report.outcomes.iter().find(|o| o.name == "broken").unwrap();
    assert!(matches!(broken.status, TaskStatus::Failed { .. }));
    let after = report.outcomes.iter().find(|o| o.name == "after").unwrap();
    assert!(matches!(
        after.status,
        TaskStatus::Skipped {
            reason: TaskSkipReason::DependencyFailed
        }
    ));

    deisolate();
}

#[tokio::test]
async fn untrusted_tasks_never_run() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let state = tempfile::tempdir().unwrap();
    isolate(state.path());

    let project = tempfile::tempdir().unwrap();
    let marker = project.path().join("ran.txt");
    let manifest_path = project.path().join("cognia.toml");
    let cmd = if cfg!(windows) {
        format!("cmd /C echo x > \"{}\"", marker.display())
    } else {
        format!("sh -c 'echo x > \"{}\"'", marker.display())
    };
    std::fs::write(&manifest_path, format!("[tasks]\ndanger = '{}'\n", cmd)).unwrap();
    // No grant.

    let (sink, _events) = capture_sink();
    let report = run_tasks(
        project.path(),
        &["danger".to_string()],
        TaskRunOptions::default(),
        &manager(),
        sink,
    )
    .await
    .unwrap();

    let prompt = report.trust_required.expect("trust prompt expected");
    assert!(!prompt.tasks.is_empty());
    assert!(report.outcomes.is_empty());
    assert!(!marker.exists(), "untrusted task must not execute");

    deisolate();
}

#[tokio::test]
async fn dependency_cycle_is_an_error() {
    let project = tempfile::tempdir().unwrap();
    std::fs::write(
        project.path().join("cognia.toml"),
        "[tasks]\na = { run = \"echo a\", depends = [\"b\"] }\nb = { run = \"echo b\", depends = [\"a\"] }\n",
    )
    .unwrap();

    let (sink, _) = capture_sink();
    let err = run_tasks(
        project.path(),
        &["a".to_string()],
        TaskRunOptions::default(),
        &manager(),
        sink,
    )
    .await
    .unwrap_err();
    assert!(err.to_string().contains("cycle"));
}

#[tokio::test]
async fn sources_outputs_skip_up_to_date_tasks() {
    let _guard = crate::core::manifest_trust::TEST_TRUST_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let state = tempfile::tempdir().unwrap();
    isolate(state.path());

    let project = tempfile::tempdir().unwrap();
    std::fs::write(project.path().join("input.txt"), "in").unwrap();
    // Output newer than the source → up-to-date.
    std::thread::sleep(std::time::Duration::from_millis(1100));
    std::fs::write(project.path().join("output.txt"), "out").unwrap();
    let manifest_path = project.path().join("cognia.toml");
    std::fs::write(
        &manifest_path,
        format!(
            "[tasks]\nbuild = {{ run = \"{}\", sources = [\"input.txt\"], outputs = [\"output.txt\"] }}\n",
            ok_cmd("BUILD")
        ),
    )
    .unwrap();
    grant_trust(&manifest_path).await;

    let (sink, _) = capture_sink();
    let report = run_tasks(
        project.path(),
        &["build".to_string()],
        TaskRunOptions::default(),
        &manager(),
        sink.clone(),
    )
    .await
    .unwrap();
    assert!(matches!(
        report.outcomes[0].status,
        TaskStatus::Skipped {
            reason: TaskSkipReason::UpToDate
        }
    ));

    // --force runs it anyway.
    let report = run_tasks(
        project.path(),
        &["build".to_string()],
        TaskRunOptions {
            force: true,
            ..Default::default()
        },
        &manager(),
        sink,
    )
    .await
    .unwrap();
    assert!(matches!(report.outcomes[0].status, TaskStatus::Succeeded));

    deisolate();
}

#[test]
fn task_config_parses_shorthands_and_full_table() {
    let manifest: crate::config::manifest::Manifest = toml::from_str(
        r#"
[tasks]
build = "cargo build"
check = ["cargo fmt --check", "cargo clippy"]

[tasks.test]
run = "cargo test"
depends = ["build"]
description = "Run tests"
sources = ["src/**/*.rs"]
outputs = ["target/stamp"]
env = { RUST_BACKTRACE = "1" }
"#,
    )
    .unwrap();

    assert_eq!(manifest.tasks["build"].run, vec!["cargo build"]);
    assert_eq!(manifest.tasks["check"].run.len(), 2);
    let test = &manifest.tasks["test"];
    assert_eq!(test.depends, vec!["build"]);
    assert_eq!(test.description.as_deref(), Some("Run tests"));
    assert_eq!(test.env.get("RUST_BACKTRACE").map(String::as_str), Some("1"));

    // Round-trips (shorthand preserved for plain tasks).
    let serialized = toml::to_string(&manifest).unwrap();
    let reparsed: crate::config::manifest::Manifest = toml::from_str(&serialized).unwrap();
    assert_eq!(reparsed.tasks["build"], manifest.tasks["build"]);
    assert_eq!(reparsed.tasks["test"], manifest.tasks["test"]);
}
