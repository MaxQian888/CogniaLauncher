//! Ancestor manifest chain (mise config-hierarchy model).
//!
//! A directory's effective manifest view is assembled from EVERY
//! `cognia.toml` / `cognia.local.toml` found walking up from the start
//! directory to the filesystem root — not just the nearest file. Layers are
//! ordered outermost-ancestor first and nearest last, with a directory's
//! local overlay immediately after its project file, so "later layer wins"
//! merging yields mise semantics:
//!
//! - `[environments]` / `[alias]` — per-key, nearest layer wins
//! - `[env]` — per-key override, dotenv files / PATH additions concatenate;
//!   evaluation order stays parent→child so a child value may reference a
//!   parent variable
//! - `[tasks]` — per task name, nearest layer replaces the whole task
//! - `[hooks]` — concatenated parent→child (every layer's hooks run)
//! - `[profiles]` / `[platforms]` — per overlay name, nearest layer wins
//!
//! Trust is NOT chain-level: every layer file keeps its own independent
//! security hash and trust grant (see `core::manifest_trust`). Callers that
//! execute code or inject env must therefore evaluate trust per layer and
//! exclude untrusted layers before merging.
//!
//! `[env]` blocks additionally resolve `_files` / `_path` entries and the
//! `{{config_root}}` template variable relative to THEIR OWN layer directory,
//! so activation-style consumers must iterate layers (see
//! [`ManifestChain::effective_env_layers`]) instead of using the merged view.

use super::types::*;
use crate::platform::fs;
use serde::Serialize;
use std::path::{Path, PathBuf};

/// Personal per-machine overlay next to `cognia.toml`; wins over its sibling
/// project file and is intended to stay out of version control (mise
/// `mise.local.toml` model).
pub const LOCAL_MANIFEST_FILENAME: &str = "cognia.local.toml";

/// Which file a chain layer came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ManifestLayerKind {
    /// `cognia.toml` — shared, committed project manifest.
    Project,
    /// `cognia.local.toml` — personal overlay, not committed.
    Local,
}

/// One manifest file discovered on the ancestor chain.
#[derive(Debug, Clone)]
pub struct ManifestLayer {
    /// Full path of the manifest file.
    pub path: PathBuf,
    /// Directory containing the file — the root that this layer's `[env]`
    /// paths and `{{config_root}}` resolve against.
    pub dir: PathBuf,
    pub kind: ManifestLayerKind,
    pub manifest: Manifest,
}

/// All manifest layers that govern a directory, outermost first.
#[derive(Debug, Clone, Default)]
pub struct ManifestChain {
    /// Outermost ancestor first, nearest last; within a directory the project
    /// file precedes its local overlay.
    pub layers: Vec<ManifestLayer>,
    /// Manifest files that exist but failed to parse: `(path, error)`. They
    /// contribute nothing to the effective view; callers surface them as
    /// warnings instead of silently ignoring a broken ancestor.
    pub errors: Vec<(PathBuf, String)>,
}

impl ManifestChain {
    /// Discover every `cognia.toml` / `cognia.local.toml` from `start` up to
    /// the filesystem root. `start` is treated as a directory.
    pub async fn discover(start: &Path) -> Self {
        let mut chain = ManifestChain::default();

        // Collect candidate directories nearest-first, then load outermost-first.
        let mut dirs: Vec<PathBuf> = Vec::new();
        let mut current = start.to_path_buf();
        loop {
            dirs.push(current.clone());
            if !current.pop() {
                break;
            }
        }

        for dir in dirs.into_iter().rev() {
            for (file_name, kind) in [
                (MANIFEST_FILENAME, ManifestLayerKind::Project),
                (LOCAL_MANIFEST_FILENAME, ManifestLayerKind::Local),
            ] {
                let path = dir.join(file_name);
                if !fs::exists(&path).await {
                    continue;
                }
                match Manifest::load(&path).await {
                    Ok(manifest) => chain.layers.push(ManifestLayer {
                        path: path.clone(),
                        dir: dir.clone(),
                        kind,
                        manifest,
                    }),
                    Err(e) => chain.errors.push((path, e.to_string())),
                }
            }
        }

        chain
    }

    /// A chain of exactly one layer — the shape global/custom manifest scopes
    /// and single-manifest tests use so every consumer can be chain-based.
    pub fn single(path: PathBuf, kind: ManifestLayerKind, manifest: Manifest) -> Self {
        let dir = path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        ManifestChain {
            layers: vec![ManifestLayer {
                path,
                dir,
                kind,
                manifest,
            }],
            errors: Vec::new(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.layers.is_empty()
    }

    /// Nearest layer of any kind (highest precedence).
    pub fn nearest(&self) -> Option<&ManifestLayer> {
        self.layers.last()
    }

    /// Nearest `cognia.toml` (Project) layer — where the lockfile lives and
    /// what defines the project identity.
    pub fn nearest_project(&self) -> Option<&ManifestLayer> {
        self.layers
            .iter()
            .rev()
            .find(|layer| layer.kind == ManifestLayerKind::Project)
    }

    /// Canonical project root: the nearest project layer's directory, falling
    /// back to the nearest layer of any kind (a lone local overlay still
    /// anchors a root).
    pub fn config_root(&self) -> Option<&Path> {
        self.nearest_project()
            .or_else(|| self.nearest())
            .map(|layer| layer.dir.as_path())
    }

    /// Paths of every layer file, outermost first (for mtime pin tracking).
    pub fn layer_paths(&self) -> Vec<PathBuf> {
        self.layers.iter().map(|layer| layer.path.clone()).collect()
    }

    /// The effective task table with each task's DEFINING layer (per name,
    /// the nearest layer wins wholesale — mise semantics). The layer matters
    /// at execution time: a task's `dir` resolves against its own layer's
    /// directory and its trust gate is that layer's grant.
    pub fn effective_tasks(&self) -> Vec<(String, TaskConfig, &ManifestLayer)> {
        let mut by_name: std::collections::HashMap<String, (TaskConfig, &ManifestLayer)> =
            std::collections::HashMap::new();
        for layer in &self.layers {
            for (name, task) in &layer.manifest.tasks {
                by_name.insert(name.clone(), (task.clone(), layer));
            }
        }
        let mut tasks: Vec<(String, TaskConfig, &ManifestLayer)> = by_name
            .into_iter()
            .map(|(name, (task, layer))| (name, task, layer))
            .collect();
        tasks.sort_by(|a, b| a.0.cmp(&b.0));
        tasks
    }

    /// Per-layer effective `[env]` blocks (platform overlay + profile applied
    /// within each layer), outermost first, empties skipped. Activation-style
    /// consumers MUST use this instead of [`Self::merged`] so each block's
    /// `_files` / `_path` / `{{config_root}}` resolve against its own layer
    /// directory while later layers still override earlier variables.
    pub fn effective_env_layers(
        &self,
        platform: &str,
        profile: Option<&str>,
    ) -> Vec<(&ManifestLayer, EnvConfig)> {
        self.layers
            .iter()
            .filter_map(|layer| {
                let env = layer.manifest.get_effective_env(platform, profile);
                if env.is_empty() {
                    None
                } else {
                    Some((layer, env))
                }
            })
            .collect()
    }

    /// Fold the chain into a single effective [`Manifest`] (later layer wins;
    /// see module docs for per-section semantics). For a single-layer chain
    /// this is exactly that layer's manifest, so `merged().config_hash()`
    /// stays byte-compatible with the pre-chain lockfile hashes.
    ///
    /// The merged `[env]` / `[hooks]` lose their per-layer directory context —
    /// use [`Self::effective_env_layers`] / iterate `layers` for anything that
    /// resolves paths or executes commands.
    pub fn merged(&self) -> Manifest {
        let mut out = Manifest::default();

        for layer in &self.layers {
            let manifest = &layer.manifest;
            out.manifest_version = manifest.manifest_version;

            // Project identity comes from project files only; a personal
            // overlay cannot rename the project.
            if layer.kind == ManifestLayerKind::Project {
                if manifest.project.name.is_some()
                    || manifest.project.version.is_some()
                    || manifest.project.description.is_some()
                {
                    out.project = manifest.project.clone();
                }
            }

            // [environments]: per-key, nearest wins.
            out.environments
                .extend(manifest.environments.clone());

            // [packages] / [custom_packages]: nearest wins per identity,
            // parent-first order preserved for the rest.
            for dep in &manifest.packages {
                let key = package_dep_key(dep);
                out.packages.retain(|existing| package_dep_key(existing) != key);
                out.packages.push(dep.clone());
            }
            for dep in &manifest.custom_packages {
                out.custom_packages
                    .retain(|existing| existing.name != dep.name);
                out.custom_packages.push(dep.clone());
            }

            // [platforms] / [profiles]: per overlay name, nearest wins.
            for (name, overlay) in &manifest.platforms {
                out.platforms.insert(name.clone(), overlay.clone());
            }
            for (name, profile) in &manifest.profiles {
                out.profiles.insert(name.clone(), profile.clone());
            }

            // [alias]: nested per env-type merge, nearest wins per alias name.
            for (env_type, table) in &manifest.alias {
                out.alias
                    .entry(env_type.clone())
                    .or_default()
                    .extend(table.clone());
            }

            // [tasks]: per task name, nearest layer replaces wholesale.
            for (name, task) in &manifest.tasks {
                out.tasks.insert(name.clone(), task.clone());
            }

            // redactions: union preserving parent→child order.
            for pattern in &manifest.redactions {
                if !out.redactions.contains(pattern) {
                    out.redactions.push(pattern.clone());
                }
            }

            // [hooks]: concatenate parent→child (every layer's hooks run).
            out.hooks
                .post_install
                .extend(manifest.hooks.post_install.iter().cloned());
            out.hooks
                .pre_update
                .extend(manifest.hooks.pre_update.iter().cloned());
            out.hooks
                .post_update
                .extend(manifest.hooks.post_update.iter().cloned());

            // [env]: per-key override, files/path concatenate (see doc caveat).
            out.env.merge(&manifest.env);

            // meta: union of bookmarks.
            for bookmark in &manifest.meta.bookmarks {
                if !out.meta.bookmarks.contains(bookmark) {
                    out.meta.bookmarks.push(bookmark.clone());
                }
            }
        }

        out
    }
}

/// Identity used for nearest-wins package dedup across layers.
fn package_dep_key(dep: &PackageDep) -> (String, String) {
    (
        dep.provider().unwrap_or("").to_lowercase(),
        dep.name().to_string(),
    )
}
