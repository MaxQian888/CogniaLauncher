//! Cross-domain cache invalidation broadcast.
//!
//! After package operations mutate backend state, sibling frontend surfaces
//! (environment detail badges, dashboard statistics, provider health) must be
//! told to refresh. This module emits a structured `cache-invalidated` event
//! consumed by the frontend invalidation bridge (`lib/cache/invalidation.ts`).

use crate::commands::package::{invalidate_package_caches, SharedSettings};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Frontend invalidation domains (must match `CacheInvalidationDomain` in
/// `lib/cache/invalidation.ts`).
pub const DOMAIN_PACKAGE_DATA: &str = "package_data";
pub const DOMAIN_PROVIDER_DATA: &str = "provider_data";
pub const DOMAIN_ENVIRONMENT_DATA: &str = "environment_data";
pub const DOMAIN_DASHBOARD: &str = "dashboard";

/// Event payload for cross-domain cache invalidation.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheInvalidatedEvent {
    pub reason: String,
    pub domains: Vec<String>,
    pub source: String,
    pub provider: Option<String>,
    pub packages: Vec<String>,
}

/// Default domain set affected by package mutations.
pub fn package_mutation_domains() -> Vec<String> {
    vec![
        DOMAIN_PACKAGE_DATA.to_string(),
        DOMAIN_PROVIDER_DATA.to_string(),
        DOMAIN_ENVIRONMENT_DATA.to_string(),
        DOMAIN_DASHBOARD.to_string(),
    ]
}

/// Emit a `cache-invalidated` event to the frontend.
pub fn emit_cache_invalidated(
    app: &AppHandle,
    reason: &str,
    domains: Vec<String>,
    provider: Option<String>,
    packages: Vec<String>,
) {
    let _ = app.emit(
        "cache-invalidated",
        CacheInvalidatedEvent {
            reason: reason.to_string(),
            domains,
            source: "backend".to_string(),
            provider,
            packages,
        },
    );
}

/// Invalidate backend package metadata caches, then broadcast the standard
/// package-mutation domain set to the frontend.
pub async fn invalidate_package_caches_and_emit(
    settings: &SharedSettings,
    app: &AppHandle,
    reason: &str,
    provider: Option<String>,
    packages: Vec<String>,
) {
    invalidate_package_caches(settings).await;
    emit_cache_invalidated(app, reason, package_mutation_domains(), provider, packages);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_invalidated_event_serializes_camel_case() {
        let event = CacheInvalidatedEvent {
            reason: "package_install".to_string(),
            domains: package_mutation_domains(),
            source: "backend".to_string(),
            provider: Some("npm".to_string()),
            packages: vec!["typescript".to_string()],
        };

        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["reason"], "package_install");
        assert_eq!(json["source"], "backend");
        assert_eq!(json["provider"], "npm");
        assert!(json.get("packages").is_some());
        assert_eq!(
            json["domains"],
            serde_json::json!([
                "package_data",
                "provider_data",
                "environment_data",
                "dashboard"
            ])
        );
    }

    #[test]
    fn package_mutation_domains_cover_all_sibling_surfaces() {
        let domains = package_mutation_domains();
        assert!(domains.contains(&DOMAIN_PACKAGE_DATA.to_string()));
        assert!(domains.contains(&DOMAIN_PROVIDER_DATA.to_string()));
        assert!(domains.contains(&DOMAIN_ENVIRONMENT_DATA.to_string()));
        assert!(domains.contains(&DOMAIN_DASHBOARD.to_string()));
    }
}
