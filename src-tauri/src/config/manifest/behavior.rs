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
