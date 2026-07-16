# Multi-Environment Management System (Round 3)

> Added 2026-07-17 on `feat/multi-env-round3`. Complements
> [project-env-detect](../architecture/project-env-detect.md) and the
> manifest system docs.

CogniaLauncher's per-project environment management follows the mise /
direnv model: version pins and environment side effects are declared in
files, discovered per directory, gated by a content-hash trust registry, and
activated by a shell hook (or consumed by the task runner / `cognia exec`).

## Manifest layer chain (mise config hierarchy)

`src-tauri/src/config/manifest/chain.rs` — `ManifestChain::discover(dir)`
collects EVERY `cognia.toml` and `cognia.local.toml` from the directory up to
the filesystem root (outermost first; a directory's local overlay follows its
project file). Merge semantics (`ManifestChain::merged`):

| Section | Semantics |
|---|---|
| `[environments]`, `[env]` vars, `[alias]` | per key, nearest layer wins |
| `[tasks]` | per task name, nearest layer replaces wholesale |
| `[hooks]` | concatenated parent→child (every layer runs) |
| `[profiles]`, `[platforms]` | per overlay name, nearest wins |
| `redactions` | union |
| packages / custom_packages | dedup by identity, nearest wins |

`cognia.local.toml` is a personal, uncommitted overlay (add it to
`.gitignore`); it can override anything except the project identity.

**Per-layer context**: `[env]` blocks resolve `_files` / `_path` /
`{{config_root}}` against THEIR OWN layer directory
(`ManifestChain::effective_env_layers`), and tasks execute with their
defining layer's dir/trust. The merged view is for planning/hashing only.

**Trust is per layer** (`core/manifest_trust.rs`): each file has its own
security hash (hooks + tasks + `[env]` keys/files/paths/venv + templated
values) and its own grant. Shell-hook activation skips untrusted layers
(version pins still activate — not a code-exec vector); `manifest apply` and
the task runner fail fast with the nearest untrusted layer's prompt.

## Environment templating

`core/env_template.rs`: `[env]` values render with `config_root`, `cwd`,
`os`/`arch`/`os_family`, `env.<NAME>` (sibling refs), `tools.<env>.version`/
`.bin` (resolved runtimes, mise parity) and trust-gated `exec()`.

`[env]._venv = ".venv"` or `{ path, create, python, uv_args, python_args }`
auto-creates (uv preferred) and activates a Python venv on entry.

## Session pins

`core/session_pin.rs`: persisted in `state/session_pins.json` (shared by GUI
and CLI processes). Each hooked shell exports a `COGNIA_SESSION_ID`; a
terminal's pins overlay the shared `__global__` session. Precedence:
**session > project detection > global**. Activation honors session pins and
mtime-tracks the store file.

## Task runner

`core/task_runner/`: `[tasks]` tables + executable file tasks under
`cognia-tasks/` / `.cognia/tasks/` (`#COGNIA key = value` headers, nested
dirs namespace with `:`). Features: `depends`/`depends_post`/`wait_for` DAG
(cycle detection, bounded parallelism), `sources`/`outputs` freshness
skipping, per-task templated env + dir + platforms + shell, streamed
redaction-masked output. Tasks run inside the directory's full activation
env. Surfaces: `task_list`/`task_run`/`task_cancel` commands (GUI Tasks
panel in `components/projects/project-tasks-panel.tsx`), CLI `cognia run` /
`tasks` / `watch`.

## Redactions

`core/redaction.rs`: `redactions = ["*_TOKEN"]` masks the VALUES of matching
env vars in hook/task output and the config-chain report. Not part of the
security hash (no code execution).

## Lockfile provenance

`manifest apply` records realized environment versions in `cognia.lock`
(`LockedEnvironment.artifact` carries URL + sha256 for direct-download
providers via `EnvironmentProvider::version_artifact` — zig, adoptium).
Locked versions satisfying the manifest spec are preferred over re-resolving;
frozen mode verifies both version and artifact checksum.

## CLI surface

`cognia run|tasks|watch`, `cognia exec [tool@ver ...] -- cmd`, `cognia
which`, `cognia shell`, `cognia hook install|uninstall|status|doctor|resolve`,
`cognia project list|add|remove|refresh|trust|profile`, `cognia env use
[--session|--global-session] | unset-session | sessions | upgrade [--bump]`,
`cognia manifest …` (chain-aware).

## GUI surface

- `/projects/detail?path=…` — project detail page: manifest panel +
  `[env]` editor + venv chip, Tasks panel, config-chain inspector
  (`project_config_chain` = mise `cfg` as a structured report).
- Manifest workspace dialog gains classic JSON export/import and mounts from
  the Projects page.
- Dashboard `projects` widget; command palette `/projects` entry.
- Setting `env_management.sync_global_path_registry` (Windows, default off):
  mirrors global switches into the persistent user PATH (registry +
  broadcast, vfox model).
