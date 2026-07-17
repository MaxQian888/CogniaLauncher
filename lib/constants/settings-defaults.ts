/**
 * Single TS-side source for fallback default values of config-backed settings.
 *
 * Values were extracted verbatim from the `|| "x"` fallback literals that the
 * section components used to hardcode, so behavior is unchanged. They mirror
 * Rust `Settings::default()` (src-tauri/src/config/settings/types.rs); on
 * desktop the runtime overlays `config_list_defaults` via useSettingsDefaults,
 * so Rust remains the runtime source of truth and this map is the synchronous
 * fallback (and the web-mode value).
 *
 * Switch semantics note: keys whose components rendered `!== "false"` default
 * to "true"; keys rendered `=== "true"` default to "false".
 */
export const SETTINGS_DEFAULTS: Record<string, string> = {
  // General
  "general.parallel_downloads": "4",
  "general.min_install_space_mb": "100",
  "general.package_download_threshold_mb": "50",
  "general.metadata_cache_ttl": "3600",
  "general.resolve_strategy": "latest",
  "general.auto_update_metadata": "true",
  "general.cache_max_size": String(5 * 1024 * 1024 * 1024),
  "general.cache_max_age_days": "30",
  "general.auto_clean_cache": "true",
  "general.cache_auto_clean_threshold": "80",
  "general.cache_monitor_interval": "300",
  "general.cache_monitor_external": "false",
  "general.download_speed_limit": "0",
  "general.update_check_concurrency": "8",

  // Network
  "network.timeout": "30",
  "network.retries": "3",
  "network.proxy": "",
  "network.no_proxy": "",

  // Security
  "security.allow_http": "false",
  "security.verify_certificates": "true",
  "security.allow_self_signed": "false",

  // Mirrors
  "mirrors.npm": "https://registry.npmjs.org",
  "mirrors.pypi": "https://pypi.org/simple",
  "mirrors.crates": "https://crates.io",
  "mirrors.go": "https://proxy.golang.org",

  // Backup
  "backup.auto_backup_enabled": "false",
  "backup.auto_backup_interval_hours": "24",
  "backup.max_backups": "10",
  "backup.retention_days": "30",

  // Startup
  "startup.scan_environments": "true",
  "startup.scan_packages": "true",
  "startup.max_concurrent_scans": "6",
  "startup.startup_timeout_secs": "30",
  "startup.integrity_check": "true",

  // Environment management
  "env_management.auto_install_missing": "false",
  "env_management.auto_writeback_on_upgrade": "false",
  "env_management.sync_global_path_registry": "false",
  "env_management.detection_strategy": "first-available",

  // Shortcuts (recorder keys are custom-rendered but their defaults are
  // centralized here; extracted from the former DEFAULT_SHORTCUTS map)
  "shortcuts.enabled": "true",
  "shortcuts.toggle_window": "CmdOrCtrl+Shift+Space",
  "shortcuts.command_palette": "CmdOrCtrl+Shift+K",
  "shortcuts.quick_search": "CmdOrCtrl+Shift+F",
};

export function getDefaultValue(key: string): string | undefined {
  return SETTINGS_DEFAULTS[key];
}
