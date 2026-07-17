//! Task collection, freshness, trust gating and DAG execution.

use super::file_tasks::discover_file_tasks;
use super::types::*;
use crate::config::manifest::ManifestChain;
use crate::core::environment::EnvironmentManager;
use crate::core::manifest_trust::{
    canonical_manifest_path, manifest_has_security_content, manifest_security_hash,
    manifest_security_summary, TrustRegistry, TrustStatus,
};
use crate::core::redaction::Redactor;
use crate::core::shell_hook::{build_dir_environment, ProjectTrustPrompt};
use crate::error::{CogniaError, CogniaResult};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Instant, SystemTime};

/// Live event sink (CLI printer / GUI Tauri events).
pub type TaskEventSink = Arc<dyn Fn(TaskEvent) + Send + Sync>;

/// Default concurrent task limit (mise `jobs` default).
const DEFAULT_JOBS: usize = 4;

/// Manifest platform-overlay key for the running OS.
fn current_platform_key() -> String {
    format!("{:?}", crate::platform::env::current_platform()).to_lowercase()
}

// ---------------------------------------------------------------------------
// Collection
// ---------------------------------------------------------------------------

/// Collect the effective tasks governing `dir`: per layer (outermost first)
/// file tasks then the `[tasks]` table (the table wins a same-name clash
/// within one layer), a nearer layer replacing a same-named task wholesale.
pub async fn collect_tasks(dir: &Path) -> CogniaResult<Vec<EffectiveTask>> {
    let chain = ManifestChain::discover(dir).await;
    let mut by_name: HashMap<String, EffectiveTask> = HashMap::new();
    for layer in &chain.layers {
        for (name, config) in discover_file_tasks(&layer.dir) {
            by_name.insert(
                name.clone(),
                EffectiveTask {
                    name,
                    config,
                    layer_path: layer.path.clone(),
                    layer_dir: layer.dir.clone(),
                    file_task: true,
                },
            );
        }
        for (name, config) in &layer.manifest.tasks {
            by_name.insert(
                name.clone(),
                EffectiveTask {
                    name: name.clone(),
                    config: config.clone(),
                    layer_path: layer.path.clone(),
                    layer_dir: layer.dir.clone(),
                    file_task: false,
                },
            );
        }
    }
    let mut tasks: Vec<EffectiveTask> = by_name.into_values().collect();
    tasks.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(tasks)
}

/// Listing view (GUI Tasks panel / `cognia tasks`), with freshness verdicts.
pub async fn list_tasks(dir: &Path) -> CogniaResult<Vec<TaskListEntry>> {
    let tasks = collect_tasks(dir).await?;
    Ok(tasks
        .iter()
        .map(|task| TaskListEntry {
            name: task.name.clone(),
            description: task.config.description.clone(),
            aliases: task.config.aliases.clone(),
            run: task.config.run.clone(),
            depends: task.config.depends.clone(),
            depends_post: task.config.depends_post.clone(),
            wait_for: task.config.wait_for.clone(),
            sources: task.config.sources.clone(),
            outputs: task.config.outputs.clone(),
            hide: task.config.hide,
            file_task: task.file_task,
            layer_path: task.layer_path.to_string_lossy().to_string(),
            up_to_date: freshness(task),
        })
        .collect())
}

// ---------------------------------------------------------------------------
// Freshness (sources/outputs timestamp skipping, mise model)
// ---------------------------------------------------------------------------

/// `Some(true)` = up-to-date (skippable); `Some(false)` = stale; `None` = not
/// applicable (task declares no sources or no outputs).
pub fn freshness(task: &EffectiveTask) -> Option<bool> {
    if task.config.sources.is_empty() || task.config.outputs.is_empty() {
        return None;
    }
    let base = task_cwd(task);
    let latest_source = latest_mtime(&base, &task.config.sources)?;
    // Any missing/unmatched output → stale.
    let Some(earliest_output) = earliest_mtime(&base, &task.config.outputs) else {
        return Some(false);
    };
    Some(earliest_output >= latest_source)
}

fn task_cwd(task: &EffectiveTask) -> PathBuf {
    match &task.config.dir {
        Some(dir) => {
            let path = Path::new(dir);
            if path.is_absolute() {
                path.to_path_buf()
            } else {
                task.layer_dir.join(path)
            }
        }
        None => task.layer_dir.clone(),
    }
}

fn glob_paths(base: &Path, patterns: &[String]) -> Vec<PathBuf> {
    let mut paths = Vec::new();
    for pattern in patterns {
        let absolute = if Path::new(pattern).is_absolute() {
            pattern.clone()
        } else {
            base.join(pattern).to_string_lossy().to_string()
        };
        if let Ok(matches) = glob::glob(&absolute) {
            for path in matches.flatten() {
                if path.is_file() {
                    paths.push(path);
                }
            }
        }
    }
    paths
}

fn latest_mtime(base: &Path, patterns: &[String]) -> Option<SystemTime> {
    glob_paths(base, patterns)
        .iter()
        .filter_map(|path| std::fs::metadata(path).and_then(|m| m.modified()).ok())
        .max()
}

fn earliest_mtime(base: &Path, patterns: &[String]) -> Option<SystemTime> {
    let paths = glob_paths(base, patterns);
    if paths.is_empty() {
        return None;
    }
    paths
        .iter()
        .filter_map(|path| std::fs::metadata(path).and_then(|m| m.modified()).ok())
        .min()
}

// ---------------------------------------------------------------------------
// Trust gate
// ---------------------------------------------------------------------------

/// Every scheduled task's defining layer must be trusted. A layer whose
/// directory provides FILE tasks is evaluated strictly (an explicit grant is
/// required even for a bare manifest — file scripts are code the manifest
/// hash cannot see). Returns the prompt for the first untrusted layer.
async fn evaluate_task_trust(
    scheduled: &[&EffectiveTask],
) -> CogniaResult<Option<ProjectTrustPrompt>> {
    let mut layer_paths: Vec<(&PathBuf, bool)> = Vec::new();
    for task in scheduled {
        match layer_paths
            .iter_mut()
            .find(|(path, _)| *path == &task.layer_path)
        {
            Some((_, has_file_tasks)) => *has_file_tasks |= task.file_task,
            None => layer_paths.push((&task.layer_path, task.file_task)),
        }
    }
    if layer_paths.is_empty() {
        return Ok(None);
    }
    let registry = TrustRegistry::load().await?;
    for (layer_path, has_file_tasks) in layer_paths {
        let manifest = crate::config::manifest::Manifest::load(layer_path)
            .await
            .unwrap_or_default();
        let canonical = canonical_manifest_path(layer_path);
        let status = if has_file_tasks {
            registry.evaluate_strict(&canonical, &manifest)
        } else if manifest_has_security_content(&manifest) {
            registry.evaluate(&canonical, &manifest, false)
        } else {
            TrustStatus::Trusted
        };
        if status != TrustStatus::Trusted {
            let summary = manifest_security_summary(&manifest);
            let reason = if status == TrustStatus::Changed {
                "changed"
            } else {
                "needs_confirm"
            };
            return Ok(Some(ProjectTrustPrompt {
                manifest_path: canonical,
                security_hash: manifest_security_hash(&manifest),
                reason: reason.to_string(),
                commands: summary.commands,
                env_keys: summary.env_keys,
                unset_keys: summary.unset_keys,
                templated_keys: summary.templated_keys,
                exec_keys: summary.exec_keys,
                dotenv_files: summary.dotenv_files,
                path_additions: summary.path_additions,
                venvs: summary.venvs,
                tasks: summary.tasks,
            }));
        }
    }
    Ok(None)
}

// ---------------------------------------------------------------------------
// DAG scheduling + execution
// ---------------------------------------------------------------------------

/// Resolve a requested name against task names and aliases.
fn resolve_name<'a>(tasks: &'a [EffectiveTask], requested: &str) -> Option<&'a EffectiveTask> {
    tasks
        .iter()
        .find(|task| task.name == requested)
        .or_else(|| {
            tasks
                .iter()
                .find(|task| task.config.aliases.iter().any(|alias| alias == requested))
        })
}

/// Compute the scheduled set + edges for the requested tasks: the transitive
/// `depends` closure, `depends_post` successors, and `wait_for` edges among
/// already-scheduled tasks.
fn build_schedule<'a>(
    tasks: &'a [EffectiveTask],
    requested: &[String],
) -> CogniaResult<(Vec<&'a EffectiveTask>, HashMap<String, Vec<String>>)> {
    let mut scheduled: HashMap<String, &EffectiveTask> = HashMap::new();
    // edges: task -> prerequisites that must finish first
    let mut prerequisites: HashMap<String, Vec<String>> = HashMap::new();

    let mut queue: Vec<String> = Vec::new();
    for name in requested {
        let task = resolve_name(tasks, name)
            .ok_or_else(|| CogniaError::Config(format!("Unknown task: {}", name)))?;
        queue.push(task.name.clone());
    }

    while let Some(name) = queue.pop() {
        if scheduled.contains_key(&name) {
            continue;
        }
        let task = resolve_name(tasks, &name)
            .ok_or_else(|| CogniaError::Config(format!("Unknown task: {}", name)))?;
        scheduled.insert(task.name.clone(), task);

        for dep in &task.config.depends {
            let dep_task = resolve_name(tasks, dep).ok_or_else(|| {
                CogniaError::Config(format!("Task {} depends on unknown task {}", name, dep))
            })?;
            prerequisites
                .entry(task.name.clone())
                .or_default()
                .push(dep_task.name.clone());
            queue.push(dep_task.name.clone());
        }
        for post in &task.config.depends_post {
            let post_task = resolve_name(tasks, post).ok_or_else(|| {
                CogniaError::Config(format!(
                    "Task {} declares unknown depends_post task {}",
                    name, post
                ))
            })?;
            prerequisites
                .entry(post_task.name.clone())
                .or_default()
                .push(task.name.clone());
            queue.push(post_task.name.clone());
        }
    }

    // wait_for: complete-before edges, but ONLY between scheduled tasks.
    let names: HashSet<String> = scheduled.keys().cloned().collect();
    for task in scheduled.values() {
        for wait in &task.config.wait_for {
            if let Some(wait_task) = resolve_name(tasks, wait) {
                if names.contains(&wait_task.name) {
                    prerequisites
                        .entry(task.name.clone())
                        .or_default()
                        .push(wait_task.name.clone());
                }
            }
        }
    }

    // Cycle detection (Kahn): every node must eventually become ready.
    let mut remaining: HashMap<String, HashSet<String>> = scheduled
        .keys()
        .map(|name| {
            (
                name.clone(),
                prerequisites
                    .get(name)
                    .map(|deps| deps.iter().cloned().collect())
                    .unwrap_or_default(),
            )
        })
        .collect();
    let mut resolved: HashSet<String> = HashSet::new();
    loop {
        let ready: Vec<String> = remaining
            .iter()
            .filter(|(_, deps)| deps.is_subset(&resolved))
            .map(|(name, _)| name.clone())
            .collect();
        if ready.is_empty() {
            break;
        }
        for name in ready {
            remaining.remove(&name);
            resolved.insert(name);
        }
    }
    if !remaining.is_empty() {
        let mut cycle: Vec<String> = remaining.into_keys().collect();
        cycle.sort();
        return Err(CogniaError::Config(format!(
            "Task dependency cycle involving: {}",
            cycle.join(", ")
        )));
    }

    let mut ordered: Vec<&EffectiveTask> = scheduled.into_values().collect();
    ordered.sort_by(|a, b| a.name.cmp(&b.name));
    Ok((ordered, prerequisites))
}

/// Run the requested tasks (plus their dependency closure) for `dir`,
/// streaming progress through `sink`. Tasks run inside the directory's full
/// activation environment (runtimes + `[env]` + venv + session pins).
pub async fn run_tasks(
    dir: &Path,
    requested: &[String],
    options: TaskRunOptions,
    manager: &EnvironmentManager,
    sink: TaskEventSink,
) -> CogniaResult<TaskRunReport> {
    let tasks = collect_tasks(dir).await?;
    let (scheduled, prerequisites) = build_schedule(&tasks, requested)?;

    let mut report = TaskRunReport::default();
    if let Some(prompt) = evaluate_task_trust(&scheduled).await? {
        report.trust_required = Some(prompt);
        return Ok(report);
    }

    // The activation env is computed once for the run directory.
    let dir_env = build_dir_environment(dir, manager, &[]).await;
    report.warnings = dir_env.warnings.clone();
    let base_env = assemble_process_env(&dir_env.mods);
    let redactor = Arc::new(dir_env.redactor.clone());
    let tools = Arc::new(dir_env.tools.clone());

    // Requested names after alias resolution get the `--` args appended.
    let requested_names: HashSet<String> = requested
        .iter()
        .filter_map(|name| resolve_name(&tasks, name).map(|task| task.name.clone()))
        .collect();

    let jobs = if options.jobs == 0 {
        DEFAULT_JOBS
    } else {
        options.jobs
    };

    let mut pending: HashMap<String, &EffectiveTask> =
        scheduled.iter().map(|t| (t.name.clone(), *t)).collect();
    let mut done: HashMap<String, bool> = HashMap::new(); // name -> succeeded
    let mut running: tokio::task::JoinSet<(String, TaskStatus, u64)> =
        tokio::task::JoinSet::new();
    let mut in_flight: usize = 0;

    loop {
        // Launch every ready task (deps all succeeded) up to the job limit.
        let ready: Vec<String> = pending
            .keys()
            .filter(|name| {
                prerequisites
                    .get(*name)
                    .map(|deps| deps.iter().all(|dep| done.get(dep).copied() == Some(true)))
                    .unwrap_or(true)
            })
            .cloned()
            .collect();

        // Tasks whose prerequisites FAILED are skipped without running.
        let blocked: Vec<String> = pending
            .keys()
            .filter(|name| {
                prerequisites
                    .get(*name)
                    .map(|deps| deps.iter().any(|dep| done.get(dep).copied() == Some(false)))
                    .unwrap_or(false)
            })
            .cloned()
            .collect();
        for name in blocked {
            pending.remove(&name);
            done.insert(name.clone(), false);
            let status = TaskStatus::Skipped {
                reason: TaskSkipReason::DependencyFailed,
            };
            sink(TaskEvent::TaskFinished {
                name: name.clone(),
                status: status.clone(),
                duration_ms: 0,
            });
            report.outcomes.push(TaskOutcome {
                name,
                status,
                duration_ms: 0,
            });
            report.failed = true;
        }

        for name in ready {
            if in_flight >= jobs {
                break;
            }
            let Some(task) = pending.remove(&name) else {
                continue;
            };
            in_flight += 1;

            let task_owned = task.clone();
            let sink_clone = sink.clone();
            let base_env_clone = base_env.clone();
            let redactor_clone = redactor.clone();
            let tools_clone = tools.clone();
            let extra_args = if requested_names.contains(&name) {
                options.args.clone()
            } else {
                Vec::new()
            };
            let force = options.force;
            running.spawn(async move {
                let started = Instant::now();
                let status = run_single_task(
                    &task_owned,
                    &base_env_clone,
                    &redactor_clone,
                    &tools_clone,
                    &extra_args,
                    force,
                    &sink_clone,
                )
                .await;
                (
                    task_owned.name,
                    status,
                    started.elapsed().as_millis() as u64,
                )
            });
        }

        if in_flight == 0 && pending.is_empty() {
            break;
        }
        if in_flight == 0 {
            // Pending tasks but none ready and none running: everything left
            // is blocked on unfinished-but-unlaunchable deps — should be
            // unreachable after cycle detection, but never spin.
            for (name, _) in pending.drain() {
                report.outcomes.push(TaskOutcome {
                    name,
                    status: TaskStatus::Skipped {
                        reason: TaskSkipReason::DependencyFailed,
                    },
                    duration_ms: 0,
                });
                report.failed = true;
            }
            break;
        }

        if let Some(joined) = running.join_next().await {
            in_flight -= 1;
            let (name, status, duration_ms) = joined
                .map_err(|e| CogniaError::Provider(format!("task worker panicked: {}", e)))?;
            let succeeded = matches!(
                status,
                TaskStatus::Succeeded | TaskStatus::Skipped { reason: TaskSkipReason::UpToDate }
                    | TaskStatus::Skipped { reason: TaskSkipReason::Platform }
            );
            if matches!(status, TaskStatus::Failed { .. }) {
                report.failed = true;
            }
            done.insert(name.clone(), succeeded);
            sink(TaskEvent::TaskFinished {
                name: name.clone(),
                status: status.clone(),
                duration_ms,
            });
            report.outcomes.push(TaskOutcome {
                name,
                status,
                duration_ms,
            });
        }
    }

    // Drain any stragglers (loop exit races).
    while let Some(joined) = running.join_next().await {
        let (name, status, duration_ms) = joined
            .map_err(|e| CogniaError::Provider(format!("task worker panicked: {}", e)))?;
        if matches!(status, TaskStatus::Failed { .. }) {
            report.failed = true;
        }
        sink(TaskEvent::TaskFinished {
            name: name.clone(),
            status: status.clone(),
            duration_ms,
        });
        report.outcomes.push(TaskOutcome {
            name,
            status,
            duration_ms,
        });
    }

    report.outcomes.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(report)
}

/// The process environment for tasks (and `cognia exec`/`shell`): current
/// env + activation PATH rebuild + activation vars.
pub fn assemble_process_env(
    mods: &crate::platform::env::EnvModifications,
) -> HashMap<String, String> {
    let mut env: HashMap<String, String> = std::env::vars().collect();
    let sep = if cfg!(windows) { ";" } else { ":" };
    let current_path = env.get("PATH").cloned().unwrap_or_default();
    let mut parts: Vec<String> = mods
        .path_prepend
        .iter()
        .map(|p| p.display().to_string())
        .collect();
    if !current_path.is_empty() {
        parts.push(current_path);
    }
    for p in &mods.path_append {
        parts.push(p.display().to_string());
    }
    env.insert("PATH".to_string(), parts.join(sep));
    for (key, value) in &mods.set_variables {
        env.insert(key.clone(), value.clone());
    }
    for key in &mods.unset_variables {
        env.remove(key);
    }
    env
}

/// Run one task's command list sequentially, streaming masked output lines.
async fn run_single_task(
    task: &EffectiveTask,
    base_env: &HashMap<String, String>,
    redactor: &Redactor,
    tools: &indexmap::IndexMap<String, crate::core::env_template::ToolTemplateInfo>,
    extra_args: &[String],
    force: bool,
    sink: &TaskEventSink,
) -> TaskStatus {
    // Platform filter.
    let platform = current_platform_key();
    if !task.config.platforms.is_empty()
        && !task.config.platforms.iter().any(|p| p == &platform)
    {
        return TaskStatus::Skipped {
            reason: TaskSkipReason::Platform,
        };
    }
    // Freshness.
    if !force && freshness(task) == Some(true) {
        return TaskStatus::Skipped {
            reason: TaskSkipReason::UpToDate,
        };
    }

    let cwd = task_cwd(task);
    // Per-task env: rendered through the same template engine as `[env]`
    // (config_root = the defining layer's dir; may reference tools).
    let mut env = base_env.clone();
    if !task.config.env.is_empty() {
        let mut template_env: indexmap::IndexMap<String, String> =
            env.iter().map(|(k, v)| (k.clone(), v.clone())).collect();
        for (key, raw) in &task.config.env {
            let ctx = crate::core::env_template::EnvTemplateContext {
                config_root: &task.layer_dir,
                cwd: &cwd,
                env: &template_env,
                tools,
                allow_exec: true,
            };
            match crate::core::env_template::render_env_value(raw, &ctx) {
                Ok(rendered) => {
                    template_env.insert(key.clone(), rendered.clone());
                    env.insert(key.clone(), rendered);
                }
                Err(e) => {
                    return TaskStatus::Failed {
                        exit_code: None,
                        message: format!("task env {}: {}", key, e),
                    };
                }
            }
        }
    }

    let mut commands = task.config.run.clone();
    if commands.is_empty() {
        return TaskStatus::Failed {
            exit_code: None,
            message: "task declares no run commands".to_string(),
        };
    }
    if !extra_args.is_empty() {
        if let Some(last) = commands.last_mut() {
            let joined = extra_args
                .iter()
                .map(|arg| {
                    if arg.contains(' ') {
                        format!("\"{}\"", arg)
                    } else {
                        arg.clone()
                    }
                })
                .collect::<Vec<_>>()
                .join(" ");
            last.push(' ');
            last.push_str(&joined);
        }
    }

    sink(TaskEvent::TaskStarted {
        name: task.name.clone(),
        commands: commands.clone(),
    });

    for command in &commands {
        match stream_command(
            &task.name,
            command,
            task.config.shell.as_deref(),
            &cwd,
            &env,
            redactor,
            task.config.quiet,
            sink,
        )
        .await
        {
            Ok(code) if code == 0 => {}
            Ok(code) => {
                return TaskStatus::Failed {
                    exit_code: Some(code),
                    message: format!("`{}` exited with {}", command, code),
                };
            }
            Err(message) => {
                return TaskStatus::Failed {
                    exit_code: None,
                    message,
                };
            }
        }
    }
    TaskStatus::Succeeded
}

/// Spawn one shell command with piped stdio and stream its (masked) lines.
#[allow(clippy::too_many_arguments)]
async fn stream_command(
    task_name: &str,
    command: &str,
    shell_override: Option<&str>,
    cwd: &Path,
    env: &HashMap<String, String>,
    redactor: &Redactor,
    quiet: bool,
    sink: &TaskEventSink,
) -> Result<i32, String> {
    use tokio::io::{AsyncBufReadExt, BufReader};

    let mut cmd = match shell_override {
        Some(shell) => {
            let mut parts = shell.split_whitespace();
            let program = parts
                .next()
                .ok_or_else(|| "empty task shell".to_string())?;
            let mut c = tokio::process::Command::new(program);
            c.args(parts);
            c.arg(command);
            c
        }
        None if cfg!(windows) => {
            let mut c = tokio::process::Command::new("cmd");
            c.args(["/C", command]);
            c
        }
        None => {
            let mut c = tokio::process::Command::new("sh");
            c.args(["-c", command]);
            c
        }
    };
    cmd.current_dir(cwd);
    cmd.env_clear();
    cmd.envs(env);
    cmd.stdout(std::process::Stdio::piped());
    cmd.stderr(std::process::Stdio::piped());
    cmd.stdin(std::process::Stdio::null());
    #[cfg(windows)]
    {
        // Never flash console windows from the GUI process.
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("failed to spawn `{}`: {}", command, e))?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let mut readers = Vec::new();
    if let Some(stdout) = stdout {
        let sink = sink.clone();
        let redactor = redactor.clone();
        let name = task_name.to_string();
        readers.push(tokio::spawn(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                if !quiet {
                    sink(TaskEvent::OutputLine {
                        name: name.clone(),
                        stream: "stdout".to_string(),
                        line: redactor.mask(&line),
                    });
                }
            }
        }));
    }
    if let Some(stderr) = stderr {
        let sink = sink.clone();
        let redactor = redactor.clone();
        let name = task_name.to_string();
        readers.push(tokio::spawn(async move {
            let mut lines = BufReader::new(stderr).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                sink(TaskEvent::OutputLine {
                    name: name.clone(),
                    stream: "stderr".to_string(),
                    line: redactor.mask(&line),
                });
            }
        }));
    }

    let status = child
        .wait()
        .await
        .map_err(|e| format!("failed to wait for `{}`: {}", command, e))?;
    for reader in readers {
        let _ = reader.await;
    }
    Ok(status.code().unwrap_or(-1))
}
