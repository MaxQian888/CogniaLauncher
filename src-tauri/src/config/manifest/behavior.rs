use super::types::*;
use crate::error::{CogniaError, CogniaResult};
use crate::platform::fs;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

impl Manifest {
    pub fn find_manifest(start_path: &Path) -> Option<PathBuf> {
        let mut current = start_path.to_path_buf();

        loop {
            let manifest_path = current.join(MANIFEST_FILENAME);
            if manifest_path.exists() {
                return Some(manifest_path);
            }

            if !current.pop() {
                break;
            }
        }

        None
    }

    pub async fn load(path: &Path) -> CogniaResult<Self> {
        let content = fs::read_file_string(path).await?;
        let manifest: Manifest = toml::from_str(&content)
            .map_err(|e| CogniaError::Parse(format!("Failed to parse manifest: {}", e)))?;
        Ok(manifest)
    }

    pub async fn load_from_dir(dir: &Path) -> CogniaResult<Option<Self>> {
        let manifest_path = dir.join(MANIFEST_FILENAME);

        if !fs::exists(&manifest_path).await {
            return Ok(None);
        }

        let manifest = Self::load(&manifest_path).await?;
        Ok(Some(manifest))
    }

    pub async fn save(&self, path: &Path) -> CogniaResult<()> {
        let content = toml::to_string_pretty(self)
            .map_err(|e| CogniaError::Config(format!("Failed to serialize manifest: {}", e)))?;
        fs::write_file_atomic(path, content.as_bytes()).await?;
        Ok(())
    }

    pub fn get_environment_version(&self, env_type: &str) -> Option<&str> {
        self.environments
            .get(env_type)
            .map(|spec| spec.version.as_str())
    }

    pub fn get_effective_packages(&self, platform: &str, profile: Option<&str>) -> Vec<PackageDep> {
        let mut packages = self.packages.clone();

        if let Some(platform_override) = self.platforms.get(platform) {
            packages.extend(platform_override.packages.clone());
        }

        if let Some(profile_name) = profile {
            if let Some(profile_config) = self.profiles.get(profile_name) {
                packages.extend(profile_config.packages.clone());
            }
        }

        packages
    }

    /// Effective environments: base layer, overridden by the current
    /// platform's overlay, overridden by the selected profile (same key →
    /// later layer wins).
    pub fn get_effective_environments(
        &self,
        platform: &str,
        profile: Option<&str>,
    ) -> HashMap<String, EnvironmentSpec> {
        let mut environments = self.environments.clone();

        if let Some(platform_override) = self.platforms.get(platform) {
            environments.extend(platform_override.environments.clone());
        }

        if let Some(profile_name) = profile {
            if let Some(profile_config) = self.profiles.get(profile_name) {
                environments.extend(profile_config.environments.clone());
            }
        }

        environments
    }

    /// Effective `[env]` block: base layer, overridden by the current
    /// platform's overlay, overridden by the selected profile (later layer
    /// wins per-key; dotenv files and PATH additions concatenate in that
    /// order). Mirrors [`Self::get_effective_environments`].
    pub fn get_effective_env(&self, platform: &str, profile: Option<&str>) -> EnvConfig {
        let mut env = self.env.clone();

        if let Some(platform_override) = self.platforms.get(platform) {
            env.merge(&platform_override.env);
        }

        if let Some(profile_name) = profile {
            if let Some(profile_config) = self.profiles.get(profile_name) {
                env.merge(&profile_config.env);
            }
        }

        env
    }

    /// User-defined version aliases (`env_type -> alias -> spec`). v1 returns the
    /// base `[alias]` table verbatim; global-over-project merging is applied at
    /// the command boundary where both manifests are loaded.
    pub fn get_effective_aliases(&self) -> HashMap<String, HashMap<String, String>> {
        self.alias.clone()
    }

    /// Stable hash over the manifest's semantically relevant content:
    /// packages, environments, custom_packages, platform overlays and
    /// profiles — explicitly excluding `[project]`, `meta` and any TOML
    /// formatting/ordering noise (devbox ConfigHash model).
    ///
    /// Stored in the lockfile on every write; `apply --frozen` fails when
    /// the manifest changed since the last lock.
    pub fn config_hash(&self) -> String {
        use sha2::{Digest, Sha256};
        use std::collections::BTreeMap;

        // Normalized, deterministic intermediate: BTreeMaps for map sections
        // and sorted tuples for list sections whose order is not semantic.
        fn norm_dep(dep: &PackageDep) -> (String, String, String, bool, Vec<String>) {
            let mut platforms: Vec<String> = match dep {
                PackageDep::Simple(_) => Vec::new(),
                PackageDep::Detailed(detailed) => detailed.platforms.clone(),
            };
            platforms.sort();
            (
                dep.provider().unwrap_or("").to_lowercase(),
                dep.name().to_string(),
                dep.version().unwrap_or("").to_string(),
                dep.is_optional(),
                platforms,
            )
        }

        fn norm_deps(deps: &[PackageDep]) -> Vec<(String, String, String, bool, Vec<String>)> {
            let mut normalized: Vec<_> = deps.iter().map(norm_dep).collect();
            normalized.sort();
            normalized
        }

        fn norm_env(spec: &EnvironmentSpec) -> (String, String, Vec<String>, Vec<String>) {
            let mut components = spec.components.clone();
            components.sort();
            let mut targets = spec.targets.clone();
            targets.sort();
            (
                spec.version.clone(),
                spec.provider.clone().unwrap_or_default(),
                components,
                targets,
            )
        }

        fn norm_envs(
            envs: &HashMap<String, EnvironmentSpec>,
        ) -> BTreeMap<String, (String, String, Vec<String>, Vec<String>)> {
            envs.iter()
                .map(|(key, spec)| (key.clone(), norm_env(spec)))
                .collect()
        }

        #[allow(clippy::type_complexity)]
        let mut customs: Vec<(
            String,
            Option<String>,
            Option<String>,
            Option<String>,
            Option<String>,
            Vec<String>,
            Option<String>,
            Option<String>,
            Vec<String>,
        )> = self
            .custom_packages
            .iter()
            .map(|dep| {
                let mut binaries = dep.binaries.clone();
                binaries.sort();
                (
                    dep.name.clone(),
                    dep.source.github.clone(),
                    dep.source.url.clone(),
                    dep.source.asset_pattern.clone(),
                    dep.version.clone(),
                    binaries,
                    dep.checksum.as_ref().and_then(|c| c.sha256.clone()),
                    dep.checksum.as_ref().and_then(|c| c.sha512.clone()),
                    // post_install order IS semantic — keep declared order.
                    dep.post_install.clone(),
                )
            })
            .collect();
        customs.sort();

        let platforms: BTreeMap<_, _> = self
            .platforms
            .iter()
            .map(|(key, overlay)| {
                (
                    key.clone(),
                    (norm_envs(&overlay.environments), norm_deps(&overlay.packages)),
                )
            })
            .collect();

        let profiles: BTreeMap<_, _> = self
            .profiles
            .iter()
            .map(|(key, profile)| {
                (
                    key.clone(),
                    (norm_envs(&profile.environments), norm_deps(&profile.packages)),
                )
            })
            .collect();

        // Aliases change what versions resolve to, so they participate in the
        // config hash (an alias edit is lockfile drift). Normalize to nested
        // BTreeMaps for determinism.
        let aliases: BTreeMap<String, BTreeMap<String, String>> = self
            .alias
            .iter()
            .map(|(env, table)| {
                (
                    env.clone(),
                    table.iter().map(|(k, v)| (k.clone(), v.clone())).collect(),
                )
            })
            .collect();

        let hash_input = serde_json::json!({
            "packages": norm_deps(&self.packages),
            "environments": norm_envs(&self.environments),
            "custom_packages": customs,
            "platforms": platforms,
            "profiles": profiles,
            "alias": aliases,
        });

        let serialized =
            serde_json::to_vec(&hash_input).unwrap_or_else(|_| format!("{:?}", hash_input).into_bytes());
        hex::encode(Sha256::digest(&serialized))
    }

    /// Environments declared only in other platforms' overlays — reported as
    /// skipped (info-level) instead of silently dropped at apply time.
    pub fn platform_skipped_environments(&self, platform: &str) -> Vec<String> {
        let effective_keys: std::collections::HashSet<String> = self
            .get_effective_environments(platform, None)
            .into_keys()
            .collect();

        let mut skipped = Vec::new();
        for (overlay_platform, overlay) in &self.platforms {
            if overlay_platform == platform {
                continue;
            }
            for (env_type, spec) in &overlay.environments {
                if !effective_keys.contains(env_type) {
                    skipped.push(format!(
                        "{}@{} ({} only)",
                        env_type, spec.version, overlay_platform
                    ));
                }
            }
        }
        skipped.sort();
        skipped
    }
}

impl PackageDep {
    pub fn name(&self) -> &str {
        match self {
            PackageDep::Simple(name) => name,
            PackageDep::Detailed(dep) => &dep.name,
        }
    }

    pub fn version(&self) -> Option<&str> {
        match self {
            PackageDep::Simple(_) => None,
            PackageDep::Detailed(dep) => dep.version.as_deref(),
        }
    }

    pub fn provider(&self) -> Option<&str> {
        match self {
            PackageDep::Simple(_) => None,
            PackageDep::Detailed(dep) => dep.provider.as_deref(),
        }
    }

    pub fn is_optional(&self) -> bool {
        match self {
            PackageDep::Simple(_) => false,
            PackageDep::Detailed(dep) => dep.optional,
        }
    }

    pub fn supports_platform(&self, platform: &str) -> bool {
        match self {
            PackageDep::Simple(_) => true,
            PackageDep::Detailed(dep) => {
                dep.platforms.is_empty() || dep.platforms.iter().any(|p| p == platform)
            }
        }
    }
}
