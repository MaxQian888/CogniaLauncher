# CLAUDE.md - Tauri Backend Module

[Root](../CLAUDE.md) > **src-tauri**

> Last Updated: 2026-04-22 | v1.9.0
> Tauri 2.9 + Rust backend for CogniaLauncher

---

## Module Responsibility

This module contains the **Rust backend** for CogniaLauncher, running as a native desktop application via Tauri. It provides:

- **IPC Commands**: Exposed to frontend via Tauri's invoke system (750+ commands across 37 modules)
- **Core Logic**: Environment and package management operations (16 modules including profiles, health_check, custom_detection, eol, history, project_env_detect, backup, terminal, system_info, validation)
- **Provider System**: Extensible provider registry for package sources (55 providers, 28 SystemEnvironmentTypes)
- **Cache Management**: Download and metadata caching with SQLite
- **Platform Abstraction**: Cross-platform file system, process, network, disk, and path operations
- **Dependency Resolution**: Version constraint resolution using PubGrub
- **Custom Detection**: User-configurable version detection rules with 9 extraction strategies
- **System Tray**: Multi-language tray with notifications and autostart
- **Profiles**: Environment configuration snapshot management
- **Health Check**: System and environment diagnostics
- **Plugin System**: WASM-based plugin runtime via Extism with permission management
- **Download Manager**: Queue-based downloads with throttling and SQLite history
- **Secret Vault**: Encrypted credential storage via Stronghold
- **Window Effects**: Native window transparency (Mica/Acrylic/Vibrancy)
- **Crash Recovery**: Frontend crash detection and diagnostic bundle export

---

## Entry & Startup

### Main Entry Points

| File | Purpose |
|------|---------|
| `src/main.rs` | Application entry point (minimal) |
| `src/lib.rs` | Library setup, Tauri builder, command registration (758 commands) |

### Initialization Flow

```rust
// src/main.rs
fn main() {
    app_lib::run();
}

// src/lib.rs
pub fn run() {
    tauri::Builder::default()
        .setup(|app| { /* logging setup, plugin init, tray init */ })
        .manage(Arc::new(RwLock::new(ProviderRegistry::new())))
        .manage(Arc::new(RwLock::new(Settings::default())))
        .manage(Arc::new(RwLock::new(TrayState::default())))
        .manage(Arc::new(RwLock::new(CustomDetectionManager::default())))
        .invoke_handler(tauri::generate_handler![ /* 758 commands */ ])
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_stronghold::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_notification::Builder::new().build())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### Global State

- **ProviderRegistry**: `Arc<RwLock<ProviderRegistry>>` - Available package providers
- **Settings**: `Arc<RwLock<Settings>>` - Application configuration
- **CancellationTokens**: `Arc<RwLock<HashMap<String, Arc<AtomicBool>>>>` - Installation cancellation tokens
- **SharedTrayState**: `Arc<RwLock<TrayState>>` - System tray state (icon, language, downloads, autostart)
- **SharedCustomDetectionManager**: `Arc<RwLock<CustomDetectionManager>>` - Custom version detection rules
- **SharedAppHandle**: `Arc<RwLock<AppHandle>>` - Global app handle for cross-command access

---

## Tauri Commands (IPC Interface)

All commands are registered in `src/lib.rs` and organized by module.

### Environment Commands (`commands::environment`) — 53 commands

| Command | Purpose |
|---------|---------|
| `env_list` | List all environment types |
| `env_get` | Get details for an environment |
| `env_install` | Install a runtime version with progress events |
| `env_uninstall` | Uninstall a runtime version |
| `env_use_global` | Set global version |
| `env_use_local` | Set local (project) version |
| `env_detect` | Detect installed versions |
| `env_detect_all` | Detect all environments |
| `env_available_versions` | Get available versions for an environment |
| `env_list_providers` | List environment providers |
| `env_resolve_alias` | Resolve version alias (lts, latest, stable) to actual version |
| `env_install_cancel` | Cancel an ongoing environment installation |
| `env_save_settings` | Save environment-specific settings |
| `env_load_settings` | Load environment-specific settings |
| `env_detect_system_all` | Detect all system-installed runtimes |
| `env_detect_providers_all` | Detect all provider-managed environments |
| `env_get_type_mapping` | Get environment type to provider mapping |
| `env_verify_install` | Verify an installation's integrity |
| `env_installed_versions` | List installed versions for an environment |
| `env_current_version` | Get currently active version |
| `env_get_detection_sources` | Get configured detection sources |
| `env_get_default_detection_sources` | Get default detection sources |
| `env_get_all_detection_sources` | Get all available detection sources |
| `env_get_eol_info` | Get end-of-life information |
| `env_get_version_eol` | Get EOL status for a specific version |
| `env_check_updates` | Check for available updates |
| `env_check_updates_all` | Check all environments for updates |
| `env_cleanup_versions` | Clean up old/unused versions |
| `env_list_global_packages` | List globally installed packages |
| `env_migrate_packages` | Migrate packages between versions |
| `rustup_list_components` | List Rustup components |
| `rustup_add_component` | Add a Rustup component |
| `rustup_remove_component` | Remove a Rustup component |
| `rustup_list_targets` | List Rustup targets |
| `rustup_add_target` | Add a Rustup target |
| `rustup_remove_target` | Remove a Rustup target |
| `rustup_show` | Show Rustup status |
| `rustup_self_update` | Update Rustup itself |
| `rustup_update_all` | Update all Rust toolchains |
| `rustup_override_set` | Set directory override |
| `rustup_override_unset` | Unset directory override |
| `rustup_override_list` | List directory overrides |
| `rustup_run` | Run command with specific toolchain |
| `rustup_which` | Locate binary for toolchain |
| `rustup_get_profile` | Get Rustup profile |
| `rustup_set_profile` | Set Rustup profile |
| `go_env_info` | Get Go environment info |
| `go_mod_tidy` | Run go mod tidy |
| `go_mod_download` | Download Go modules |
| `go_clean_cache` | Clean Go build cache |
| `go_cache_info` | Get Go cache info |

**Progress Events:**
- `env-install-progress`: Emitted during installation with steps (fetching, downloading, extracting, configuring, done, error)

### Package Commands (`commands::package`) — 17 commands

| Command | Purpose |
|---------|---------|
| `package_search` | Search for packages |
| `package_info` | Get package details |
| `package_install` | Install a package |
| `pre_install_validate` | Validate before install |
| `package_uninstall` | Uninstall a package |
| `package_list` | List installed packages |
| `provider_list` | List available providers |
| `provider_check` | Check if provider is available |
| `provider_status` | Get provider status |
| `provider_system_list` | List system package managers |
| `provider_status_all` | Status of all providers |
| `package_check_installed` | Check if package is installed |
| `package_versions` | Get available versions |
| `provider_enable` | Enable a provider |
| `provider_disable` | Disable a provider |
| `provider_set_priority` | Set provider priority |
| `resolve_dependency_conflict` | Resolve dependency conflicts |

### Config Commands (`commands::config`) — 16 commands

| Command | Purpose |
|---------|---------|
| `config_get` | Get configuration value |
| `config_set` | Set configuration value |
| `config_list` | List all configuration |
| `config_list_defaults` | List default configuration values |
| `config_reset` | Reset configuration to default |
| `config_export` | Export configuration to file |
| `config_import` | Import configuration from file |
| `detect_system_proxy` | Auto-detect system proxy settings |
| `test_proxy_connection` | Test proxy connectivity |
| `get_cognia_dir` | Get Cognia data directory |
| `get_platform_info` | Get platform information |
| `get_disk_info` | Get disk information |
| `get_network_interfaces` | List network interfaces |
| `get_components_info` | Get system component info |
| `get_battery_info` | Get battery information |
| `app_check_init` | Check if app is initialized |

### Cache Commands (`commands::cache`) — 44 commands

| Command | Purpose |
|---------|---------|
| `cache_info` | Get cache statistics |
| `cache_clean` | Clean cache |
| `cache_verify` | Verify cache integrity |
| `cache_repair` | Repair cache |
| `get_cache_settings` | Get cache settings |
| `set_cache_settings` | Update cache settings |
| `cache_list_entries` | List cache entries |
| `cache_get_entry` | Get specific cache entry |
| `cache_delete_entry` | Delete a cache entry |
| `cache_clear_all` | Clear all cache |
| `cache_get_size` | Get total cache size |
| `cache_list_types` | List cache types |
| `cache_clean_by_type` | Clean cache by type |
| `cache_cleanup_trash` | Empty trash |
| `cache_list_trash` | List trashed items |
| `cache_restore_trash` | Restore from trash |
| `cache_preview_cleanup` | Preview cleanup impact |
| `cache_get_history` | Get cleanup history |
| `cache_clear_history` | Clear cleanup history |
| `cache_schedule_cleanup` | Schedule automatic cleanup |
| `cache_get_schedule` | Get cleanup schedule |
| `external_cache_list` | List external caches |
| `external_cache_scan` | Scan for external caches |
| `external_cache_clean` | Clean external caches |
| `external_cache_analyze` | Analyze external cache usage |
| `cache_db_optimize` | Optimize SQLite database |
| `cache_db_vacuum` | Vacuum SQLite database |
| `cache_db_stats` | Get database statistics |
| `cache_migration_status` | Get migration status |
| `cache_run_migration` | Run pending migrations |
| `cache_export` | Export cache data |
| `cache_import` | Import cache data |
| `cache_create_snapshot` | Create cache snapshot |
| `cache_restore_snapshot` | Restore from snapshot |
| `cache_compare_snapshots` | Compare two snapshots |
| `cache_get_corruption_report` | Get corruption report |
| `cache_repair_corruption` | Repair corrupted entries |
| `cache_set_max_size` | Set max cache size |
| `cache_get_max_size` | Get max cache size |
| `cache_get_oldest_entry` | Get oldest cache entry |
| `cache_get_newest_entry` | Get newest cache entry |
| `cache_bulk_delete` | Bulk delete entries |
| `cache_search_entries` | Search cache entries |
| `cache_get_metadata` | Get cache metadata |

### Batch Commands (`commands::batch`) — 12 commands

| Command | Purpose |
|---------|---------|
| `batch_install` | Install multiple packages |
| `batch_uninstall` | Uninstall multiple packages |
| `batch_update` | Update multiple packages |
| `resolve_dependencies` | Resolve package dependencies |
| `check_updates` | Check for package updates |
| `package_pin` | Pin package version |
| `package_unpin` | Unpin package version |
| `get_pinned_packages` | List pinned packages |
| `package_rollback` | Rollback package version |
| `get_install_history` | Get installation history |
| `batch_install_with_deps` | Install with dependency resolution |
| `batch_operation_status` | Get batch operation status |

### Download Commands (`commands::download`) — 38 commands

| Command | Purpose |
|---------|---------|
| `download_add` | Add new download task |
| `download_list` | List active downloads |
| `download_get` | Get specific download details |
| `download_pause` | Pause a download |
| `download_resume` | Resume paused download |
| `download_cancel` | Cancel a download |
| `download_remove` | Remove download from list |
| `download_pause_all` | Pause all downloads |
| `download_resume_all` | Resume all downloads |
| `download_cancel_all` | Cancel all downloads |
| `download_retry_failed` | Retry failed downloads |
| `download_clear_finished` | Clear completed downloads |
| `download_stats` | Get download statistics |
| `download_set_speed_limit` | Set speed limit (KB/s) |
| `download_get_speed_limit` | Get current speed limit |
| `download_set_max_concurrent` | Set max concurrent downloads |
| `download_history_list` | List download history |
| `download_history_search` | Search download history |
| `download_history_remove` | Remove entry from history |
| `download_history_clear` | Clear download history |
| `download_history_stats` | Get download history statistics |
| `disk_space_check` | Check available disk space |
| `disk_space_get` | Get disk space information |
| `download_queue_reorder` | Reorder download queue |
| `download_schedule` | Schedule a download |
| `download_get_schedule` | Get download schedule |
| `download_set_priority` | Set download priority |
| `download_get_throttle` | Get throttle settings |
| `download_set_throttle` | Set throttle settings |
| `download_export_history` | Export download history |
| `download_import_history` | Import download history |
| `download_get_default_dir` | Get default download directory |
| `download_set_default_dir` | Set default download directory |
| `download_mirror_test` | Test download mirror speed |
| `download_mirror_list` | List configured mirrors |
| `download_mirror_add` | Add download mirror |
| `download_mirror_remove` | Remove download mirror |

### Search Commands (`commands::search`) — 3 commands

| Command | Purpose |
|---------|---------|
| `advanced_search` | Advanced package search with filters |
| `search_suggestions` | Get search suggestions |
| `compare_packages` | Compare multiple packages |

### Updater Commands (`commands::updater`) — 2 commands

| Command | Purpose |
|---------|---------|
| `self_check_update` | Check for application updates |
| `self_update` | Install available update |

### Custom Detection Commands (`commands::custom_detection`) — 17 commands

| Command | Purpose |
|---------|---------|
| `custom_rule_list` | List all custom detection rules |
| `custom_rule_get` | Get specific rule by ID |
| `custom_rule_add` | Add new detection rule |
| `custom_rule_update` | Update existing rule |
| `custom_rule_delete` | Delete a rule |
| `custom_rule_toggle` | Enable/disable rule |
| `custom_rule_presets` | Get built-in preset rules |
| `custom_rule_import_presets` | Import preset rules |
| `custom_rule_detect` | Detect version using custom rules |
| `custom_rule_detect_all` | Detect all versions in directory |
| `custom_rule_test` | Test rule against file |
| `custom_rule_validate_regex` | Validate regex pattern |
| `custom_rule_export` | Export rules to JSON |
| `custom_rule_import` | Import rules from JSON |
| `custom_rule_list_by_env` | Get rules for environment type |
| `custom_rule_extraction_types` | Get supported extraction strategies |
| `custom_rule_batch_update` | Batch update rules |

### System Tray Commands (`tray.rs`) — 12 commands

| Command | Purpose |
|---------|---------|
| `tray_set_icon_state` | Set tray icon state (normal, downloading, update, error) |
| `tray_update_tooltip` | Update tray tooltip text |
| `tray_set_active_downloads` | Set active download count |
| `tray_set_has_update` | Set update availability flag |
| `tray_set_language` | Set tray menu language (en/zh) |
| `tray_set_click_behavior` | Set left-click behavior |
| `tray_get_state` | Get current tray state |
| `tray_is_autostart_enabled` | Check if autostart is enabled |
| `tray_enable_autostart` | Enable application autostart |
| `tray_disable_autostart` | Disable application autostart |
| `tray_send_notification` | Send system notification |
| `tray_rebuild` | Rebuild tray menu |

### Log Commands (`commands::log`) — 10 commands

| Command | Purpose |
|---------|---------|
| `log_list_files` | List all log files |
| `log_query` | Query log entries with filters |
| `log_export` | Export logs to file |
| `log_clear` | Clear log files |
| `log_get_dir` | Get log directory path |
| `log_get_total_size` | Get total size of all log files |
| `log_stream` | Stream log entries in real-time |
| `log_search` | Search log entries |
| `log_get_level_counts` | Get log level distribution |
| `log_rotate` | Rotate log files |

### WSL Commands (`commands::wsl`) — 58 commands — Windows only

| Command | Purpose |
|---------|---------|
| `wsl_list_distros` | List installed WSL distributions |
| `wsl_list_online` | List available distributions from Microsoft |
| `wsl_status` | Get WSL status and kernel version |
| `wsl_terminate` | Terminate a specific distribution |
| `wsl_shutdown` | Shutdown all WSL distributions |
| `wsl_set_default` | Set default distribution |
| `wsl_set_version` | Set WSL version for a distribution |
| `wsl_set_default_version` | Set default WSL version |
| `wsl_export` | Export distribution to file |
| `wsl_import` | Import distribution from file |
| `wsl_import_in_place` | Import distribution in-place |
| `wsl_update` | Update WSL |
| `wsl_launch` | Launch a distribution |
| `wsl_list_running` | List running distributions |
| `wsl_is_available` | Check if WSL is available |
| `wsl_mount` | Mount a disk in WSL |
| `wsl_unmount` | Unmount a disk from WSL |
| `wsl_get_ip` | Get IP address of a distribution |
| `wsl_change_default_user` | Change default user for a distribution |
| `wsl_get_distro_config` | Get per-distro wsl.conf configuration |
| `wsl_set_distro_config` | Set per-distro wsl.conf values |
| `wsl_exec` | Execute command in WSL distro |
| `wsl_copy` | Copy files to/from WSL |
| `wsl_get_filesystem` | Get filesystem info for distro |
| `wsl_get_services` | List services in distro |
| `wsl_manage_service` | Start/stop/restart a service |
| `wsl_get_network` | Get network configuration |
| `wsl_port_forward` | Manage port forwarding |
| `wsl_backup` | Backup a distribution |
| `wsl_restore` | Restore a distribution |
| `wsl_create_snapshot` | Create a snapshot |
| `wsl_restore_snapshot` | Restore from snapshot |
| `wsl_list_snapshots` | List snapshots |
| `wsl_delete_snapshot` | Delete a snapshot |
| `wsl_get_default` | Get default distribution |
| `wsl_get_kernel_version` | Get WSL kernel version |
| `wsl_update_kernel` | Update WSL kernel |
| `wsl_repair` | Repair WSL installation |
| `wsl_unregister` | Unregister a distribution |
| `wsl_install_distro` | Install a new distribution |
| `wsl_get_storage` | Get storage usage |
| `wsl_compact` | Compact VHDx |
| `wsl_set_memory` | Set memory limit |
| `wsl_set_processor` | Set processor count |
| `wsl_get_settings` | Get WSL settings |
| `wsl_set_settings` | Set WSL settings |
| `wsl_list_apps` | List Windows apps in distro |
| `wsl_run_windows_app` | Run Windows app from WSL |
| `wsl_get_interop` | Get interop status |
| `wsl_set_interop` | Set interop status |
| `wsl_get_gui_support` | Get GUI support status |
| `wsl_set_gui_support` | Set GUI support |
| `wsl_list_usb_devices` | List USB devices |
| `wsl_attach_usb` | Attach USB device |
| `wsl_detach_usb` | Detach USB device |
| `wsl_get_firewall` | Get firewall rules |
| `wsl_set_firewall` | Set firewall rules |
| `wsl_get_dns` | Get DNS configuration |
| `wsl_set_dns` | Set DNS configuration |

### GitHub Commands (`commands::github`) — 15 commands

| Command | Purpose |
|---------|---------|
| `github_get_releases` | Get releases for a GitHub repo |
| `github_get_release_assets` | Get assets for a specific release |
| `github_download_asset` | Download a release asset |
| `github_get_latest_release` | Get latest release info |
| `github_search_repos` | Search GitHub repositories |
| `github_get_rate_limit` | Get API rate limit status |
| `github_compare_versions` | Compare two versions |
| `github_match_asset` | Match asset for platform |
| `github_get_repo_info` | Get repository metadata |
| `github_get_contributors` | Get contributor list |
| `github_get_tags` | Get repository tags |
| `github_get_branches` | Get repository branches |
| `github_get_readme` | Get repository README |
| `github_get_license` | Get repository license |
| `github_get_languages` | Get repository language stats |

### GitLab Commands (`commands::gitlab`) — 22 commands

| Command | Purpose |
|---------|---------|
| `gitlab_get_releases` | Get releases for a GitLab project |
| `gitlab_get_release_assets` | Get assets for a specific release |
| `gitlab_download_asset` | Download a release asset |
| `gitlab_get_latest_release` | Get latest release info |
| `gitlab_search_projects` | Search GitLab projects |
| `gitlab_get_project_info` | Get project metadata |
| `gitlab_get_project_tree` | Get repository file tree |
| `gitlab_get_file_content` | Get file content |
| `gitlab_get_merge_requests` | List merge requests |
| `gitlab_get_issues` | List issues |
| `gitlab_get_pipelines` | List CI pipelines |
| `gitlab_get_job_artifacts` | Get CI job artifacts |
| `gitlab_get_container_registry` | List container images |
| `gitlab_get_packages` | List package registry |
| `gitlab_add_instance` | Add GitLab instance |
| `gitlab_remove_instance` | Remove GitLab instance |
| `gitlab_list_instances` | List configured instances |
| `gitlab_set_token` | Set API token |
| `gitlab_get_token` | Get API token status |
| `gitlab_test_connection` | Test instance connection |
| `gitlab_get_rate_limit` | Get rate limit status |
| `gitlab_compare_versions` | Compare two versions |

### Git Commands (`commands::git`) — 145 commands

| Command | Purpose |
|---------|---------|
| `git_is_available` | Check if git is installed |
| `git_get_version` | Get git version string |
| `git_get_executable_path` | Get git executable path |
| `git_get_support_snapshot` | Get structured feature support snapshot |
| `git_install` | Install git via system package manager |
| `git_update` | Update git to latest version |
| `git_get_config` | Get global git config entries |
| `git_set_config` | Set a global git config value |
| `git_remove_config` | Remove a global git config key |
| `git_get_config_value` | Get single config value by key |
| `git_get_config_file_path` | Get global config file path |
| `git_list_aliases` | List all git aliases |
| `git_set_config_if_unset` | Set config only if not already set |
| `git_get_repo_info` | Get repository info (branch, dirty, head) |
| `git_get_log` | Get commit log with filters |
| `git_get_branches` | Get branch list |
| `git_get_remotes` | Get remote list |
| `git_get_tags` | Get tag list |
| `git_get_stashes` | Get stash list |
| `git_get_contributors` | Get contributor list |
| `git_get_file_history` | Get file modification history |
| `git_get_blame` | Get blame info for a file |
| `git_get_diff` | Get diff for changes |
| `git_get_status` | Get working tree status |
| `git_stage_files` | Stage files for commit |
| `git_unstage_files` | Unstage files |
| `git_discard_changes` | Discard working tree changes |
| `git_commit` | Create a commit |
| `git_push` | Push to remote |
| `git_pull` | Pull from remote |
| `git_fetch` | Fetch from remote |
| `git_merge` | Merge branches |
| `git_rebase` | Rebase branch |
| `git_cherry_pick` | Cherry-pick commits |
| `git_revert` | Revert commits |
| `git_reset` | Reset to commit |
| `git_checkout` | Checkout branch or file |
| `git_create_branch` | Create new branch |
| `git_delete_branch` | Delete branch |
| `git_rename_branch` | Rename branch |
| `git_switch_branch` | Switch to branch |
| `git_clone` | Clone repository |
| `git_init_repo` | Initialize new repository |
| `git_add_remote` | Add remote |
| `git_remove_remote` | Remove remote |
| `git_set_remote_url` | Set remote URL |
| `git_get_submodules` | List submodules |
| `git_update_submodules` | Update submodules |
| `git_get_lfs_status` | Get Git LFS status |
| `git_lfs_track` | Track files with LFS |
| `git_lfs_untrack` | Untrack files from LFS |
| `git_lfs_push` | Push LFS objects |
| `git_get_bisect_log` | Get bisect log |
| `git_get_reflog` | Get reflog |
| `git_get_worktrees` | List worktrees |
| `git_add_worktree` | Add worktree |
| `git_remove_worktree` | Remove worktree |
| `git_get_hooks` | List hooks |
| `git_run_hook` | Run a hook |
| `git_get_ignore_patterns` | Get ignore patterns |
| `git_add_ignore_pattern` | Add ignore pattern |
| `git_get_attributes` | Get gitattributes |
| `git_get_notes` | Get git notes |
| `git_add_note` | Add git note |
| `git_get_tags_with_messages` | Get annotated tags |
| `git_create_annotated_tag` | Create annotated tag |
| `git_delete_tag` | Delete tag |
| `git_verify_tag` | Verify tag signature |
| `git_get_stash_diff` | Get stash diff |
| `git_apply_stash` | Apply stash |
| `git_drop_stash` | Drop stash |
| `git_pop_stash` | Pop stash |
| `git_branch_merge_base` | Find merge base |
| `git_branch_contains` | Check if branch contains commit |
| `git_get_patch` | Generate patch |
| `git_apply_patch` | Apply patch |
| `git_get_archive` | Create archive |
| `git_bundle_create` | Create bundle |
| `git_bundle_verify` | Verify bundle |
| `git_bundle_list_heads` | List bundle heads |
| `git_get_remotes_with_branches` | Get remote branches |
| `git_prune_remotes` | Prune stale remote branches |
| `git_get_commit_info` | Get detailed commit info |
| `git_get_tree` | Get tree for commit |
| `git_get_blob` | Get blob content |
| `git_ls_files` | List tracked files |
| `git_ls_untracked` | List untracked files |
| `git_ls_ignored` | List ignored files |
| `git_get_merge_conflicts` | Get merge conflicts |
| `git_resolve_conflict` | Resolve merge conflict |
| `git_get_rerere` | Get rerere status |
| `git_clean_untracked` | Clean untracked files |
| `git_get_shortlog` | Get shortlog summary |
| `git_get_describe` | Describe commit |
| `git_get_show` | Show commit details |
| `git_get_format_patch` | Format patch series |
| `git_get_send_email` | Prepare email patches |
| `git_get_grep` | Grep in repository |
| `git_get_shelves` | List shelves |
| `git_create_shelf` | Create shelf |
| `git_restore_shelf` | Restore shelf |
| `git_delete_shelf` | Delete shelf |
| `git_get_config_sections` | List config sections |
| `git_rename_config_section` | Rename config section |
| `git_get_config_diff` | Diff config against defaults |
| `git_get_toplevel` | Get repository root |
| `git_get_common_dir` | Get git common directory |
| `git_get_object_dir` | Get object database path |
| `git_get_ref_dir` | Get refs directory |
| `git_get_head_ref` | Get HEAD reference |
| `git_get_symbolic_ref` | Get symbolic reference |
| `git_update_ref` | Update reference |
| `git_delete_ref` | Delete reference |
| `git_get_packed_refs` | Get packed refs |
| `git_verify_commit` | Verify commit signature |
| `git_get_mailmap` | Get mailmap |
| `git_get_credentials` | Get credential helpers |
| `git_set_credentials` | Set credential helper |
| `git_get_protocol` | Get protocol version |
| `git_set_protocol` | Set protocol version |
| `git_get_sparse_checkout` | Get sparse-checkout status |
| `git_set_sparse_checkout` | Set sparse-checkout patterns |
| `git_get_partial_clone` | Get partial clone filter |
| `git_set_partial_clone` | Set partial clone filter |
| `git_get_maintenance` | Get maintenance status |
| `git_set_maintenance` | Set maintenance schedule |
| `git_get_fsmonitor` | Get fsmonitor status |
| `git_set_fsmonitor` | Set fsmonitor hook |
| `git_get_safe_directory` | Get safe directories |
| `git_add_safe_directory` | Add safe directory |
| `git_remove_safe_directory` | Remove safe directory |
| `git_get_core_settings` | Get core git settings |
| `git_set_core_settings` | Set core git settings |
| `git_get_diff_settings` | Get diff settings |
| `git_set_diff_settings` | Set diff settings |
| `git_get_merge_settings` | Get merge settings |
| `git_set_merge_settings` | Set merge settings |
| `git_get_rebase_settings` | Get rebase settings |
| `git_set_rebase_settings` | Set rebase settings |
| `git_get_pull_settings` | Get pull settings |
| `git_set_pull_settings` | Set pull settings |
| `git_get_push_settings` | Get push settings |
| `git_set_push_settings` | Set push settings |
| `git_get_fetch_settings` | Get fetch settings |
| `git_set_fetch_settings` | Set fetch settings |
| `git_get_color_settings` | Get color settings |
| `git_set_color_settings` | Set color settings |
| `git_get_alias` | Get specific alias |
| `git_set_alias` | Set alias |
| `git_remove_alias` | Remove alias |
| `git_get_url_rewrite` | Get URL rewrite rules |
| `git_set_url_rewrite` | Set URL rewrite |
| `git_remove_url_rewrite` | Remove URL rewrite |
| `git_get_include_paths` | Get include paths |
| `git_add_include_path` | Add include path |
| `git_remove_include_path` | Remove include path |

### Health Check Commands (`commands::health_check`) — 5 commands

| Command | Purpose |
|---------|---------|
| `health_check_environment` | Run health check on a specific environment |
| `health_check_all` | Run canonical health checks across system, environments, and providers |
| `health_check_package_manager` | Run health check on a specific provider / package manager |
| `health_check_package_managers` | Run health checks on all provider / package manager targets |
| `health_check_fix` | Preview or apply a supported remediation for a detected issue |

### Profiles Commands (`commands::profiles`) — 11 commands

| Command | Purpose |
|---------|---------|
| `profile_list` | List all saved profiles |
| `profile_get` | Get a specific profile |
| `profile_create` | Create profile from current environment state |
| `profile_apply` | Apply a profile (switch versions) |
| `profile_delete` | Delete a profile |
| `profile_update` | Update an existing profile |
| `profile_export` | Export profile to file |
| `profile_import` | Import profile from file |
| `profile_duplicate` | Duplicate an existing profile |
| `profile_compare` | Compare two profiles |
| `profile_validate` | Validate profile integrity |

### Launch Commands (`commands::launch`) — 6 commands

| Command | Purpose |
|---------|---------|
| `launch_with_env` | Launch program with environment modifications |
| `launch_with_streaming` | Launch with streaming output |
| `env_activate` | Get activation script for an environment |
| `env_get_info` | Get environment info (paths, versions) |
| `exec_shell_with_env` | Execute shell command with environment |
| `which_program` | Find program location in PATH |

### Shim/PATH Commands (`commands::shim`) — 10 commands

| Command | Purpose |
|---------|---------|
| `shim_create` | Create a shim for an executable |
| `shim_remove` | Remove a shim |
| `shim_list` | List all created shims |
| `shim_update` | Update a shim's target |
| `shim_regenerate_all` | Regenerate all shims |
| `path_status` | Get PATH configuration status |
| `path_setup` | Add paths to system PATH |
| `path_remove` | Remove paths from system PATH |
| `path_check` | Check if a path is in PATH |
| `path_get_add_command` | Get shell command to add path |

### Manifest Commands (`commands::manifest`) — 2 commands

| Command | Purpose |
|---------|---------|
| `manifest_read` | Read project manifest (package.json, Cargo.toml, etc.) |
| `manifest_init` | Initialize a new cognia.toml manifest file |

### FS Utils Commands (`commands::fs_utils`) — 1 command

| Command | Purpose |
|---------|---------|
| `validate_path` | Validate and inspect a file path (security, permissions, disk space) |

### Backup Commands (`commands::backup`) — 10 commands

| Command | Purpose |
|---------|---------|
| `backup_create` | Create a backup |
| `backup_restore` | Restore from backup |
| `backup_list` | List backups |
| `backup_delete` | Delete a backup |
| `backup_validate` | Validate backup integrity |
| `backup_export` | Export backup to file |
| `backup_import` | Import backup from file |
| `backup_cleanup` | Clean old backups |
| `db_integrity_check` | Check database integrity |
| `db_get_info` | Get database info |

### Envvar Commands (`commands::envvar`) — 20 commands

| Command | Purpose |
|---------|---------|
| `envvar_get_overview` | Get environment variable overview |
| `envvar_reveal_value` | Reveal a specific variable value |
| `envvar_set_process` | Set process-scope variable |
| `envvar_remove_process` | Remove process-scope variable |
| `envvar_get_persistent` | Get persistent variable |
| `envvar_set_persistent` | Set persistent variable |
| `envvar_remove_persistent` | Remove persistent variable |
| `envvar_get_path` | Get PATH entries |
| `envvar_add_path_entry` | Add PATH entry |
| `envvar_remove_path_entry` | Remove PATH entry |
| `envvar_reorder_path` | Reorder PATH entries |
| `envvar_import_env_file` | Import from .env file |
| `envvar_preview_import_env_file` | Preview import without applying |
| `envvar_apply_import_preview` | Apply previewed import |
| `envvar_export_env_file` | Export to .env file |
| `envvar_list_persistent` | List all persistent variables |
| `envvar_list_persistent_typed` | List typed persistent variables |
| `envvar_list_persistent_typed_summaries` | Get summaries |
| `envvar_detect_conflicts` | Detect variable conflicts |
| `envvar_resolve_conflict` | Resolve a conflict |

### Plugin Commands (`commands::plugin`) — 20 commands

| Command | Purpose |
|---------|---------|
| `plugin_list` | List installed plugins |
| `plugin_get_info` | Get plugin info |
| `plugin_list_all_tools` | List all plugin tools |
| `plugin_get_tools` | Get tools for a plugin |
| `plugin_import_local` | Import local plugin |
| `plugin_install` | Install plugin from source |
| `plugin_install_marketplace` | Install from marketplace |
| `plugin_install_marketplace_with_result` | Install with detailed result |
| `plugin_uninstall` | Uninstall plugin |
| `plugin_enable` | Enable plugin |
| `plugin_disable` | Disable plugin |
| `plugin_reload` | Reload plugin |
| `toolbox_cancel_tool` | Cancel running tool |
| `plugin_get_permissions` | Get plugin permissions |
| `plugin_get_permission_mode` | Get permission mode |
| `plugin_grant_permission` | Grant permission |
| `plugin_revoke_permission` | Revoke permission |
| `plugin_get_data_dir` | Get plugin data directory |
| `plugin_get_locales` | Get plugin locales |
| `plugin_scaffold` | Scaffold new plugin |

### Terminal Commands (`commands::terminal`) — 23 commands

| Command | Purpose |
|---------|---------|
| `terminal_detect_shells` | Detect installed shells |
| `terminal_get_shell_info` | Get shell info |
| `terminal_check_shell_health` | Check shell health |
| `terminal_measure_startup` | Measure shell startup time |
| `terminal_list_profiles` | List terminal profiles |
| `terminal_get_profile` | Get profile details |
| `terminal_create_profile` | Create new profile |
| `terminal_update_profile` | Update profile |
| `terminal_delete_profile` | Delete profile |
| `terminal_get_default_profile` | Get default profile |
| `terminal_set_default_profile` | Set default profile |
| `terminal_launch_profile` | Launch terminal with profile |
| `terminal_launch_profile_detailed` | Launch with full options |
| `terminal_get_proxy_env_vars` | Get proxy environment variables |
| `terminal_list_templates` | List profile templates |
| `terminal_create_custom_template` | Create custom template |
| `terminal_delete_custom_template` | Delete custom template |
| `terminal_save_profile_as_template` | Save profile as template |
| `terminal_create_profile_from_template` | Create from template |
| `terminal_read_config` | Read terminal configuration |

### Toolbox Commands (`commands::toolbox`) — 6 commands

| Command | Purpose |
|---------|---------|
| `toolbox_hash_file` | Hash a file (md5/sha1/sha256/sha384/sha512) |
| `toolbox_read_file_for_tool` | Read file for tool processing (size-capped) |
| `toolbox_write_tool_output` | Write tool output |
| `toolbox_resolve_path` | Resolve `~`/env vars in a path |
| `toolbox_decode_certificate` | Decode X.509 certificate (PEM/base64/hex-DER) |
| `toolbox_get_public_ip` | Fetch public IP (explicit user action) |

Note: `toolbox_cancel_tool` (cancel a running plugin tool) lives in `commands::plugin`.

### Diagnostic Commands (`commands::diagnostic`) — 6 commands

| Command | Purpose |
|---------|---------|
| `diagnostic_export_bundle` | Export diagnostic bundle |
| `diagnostic_capture_frontend_crash` | Capture frontend crash |
| `diagnostic_get_default_export_path` | Get default export path |
| `diagnostic_check_last_crash` | Check for last crash |
| `diagnostic_list_crash_reports` | List crash reports |
| `diagnostic_dismiss_crash` | Dismiss crash notification |

### Feedback Commands (`commands::feedback`) — 6 commands

| Command | Purpose |
|---------|---------|
| `feedback_save` | Save feedback |

### Secrets Commands (`commands::secrets`) — 5 commands

| Command | Purpose |
|---------|---------|
| `secret_vault_status` | Get vault status |
| `secret_vault_setup` | Setup vault |
| `secret_vault_unlock` | Unlock vault |
| `secret_vault_lock` | Lock vault |
| `secret_vault_reset` | Reset vault |

### Window Effect Commands (`commands::window_effect`) — 3 commands

| Command | Purpose |
|---------|---------|
| `window_effect_apply` | Apply window effect (mica/acrylic/vibrancy) |
| `window_effect_clear` | Clear window effect |
| `window_effect_get_supported` | Get supported effects for platform |

### Provider-Specific Commands

#### Brew (`commands::brew`) — 16 commands
macOS Homebrew-specific operations.

#### Conda (`commands::conda`) — 13 commands
Conda environment and package management.

#### MacPorts (`commands::macports`) — 10 commands
macOS MacPorts-specific operations.

#### Pipx (`commands::pipx`) — 7 commands
Python pipx tool management.

#### Poetry (`commands::poetry`) — 9 commands
Python Poetry project management.

#### UV (`commands::uv`) — 21 commands
Python uv tool management.

#### Winget (`commands::winget`) — 14 commands
Windows winget package manager operations.

#### Xmake (`commands::xmake`) — 11 commands
C/C++ Xmake build system operations.

---

## Core Modules

### commands/ - Tauri Command Handlers

**Purpose:** Implement Tauri commands exposed to frontend

**Structure:**
- Each file in `commands/` exports multiple commands
- Commands use `#[tauri::command]` attribute
- Return `Result<T, E>` where E implements `serde::Serialize`

**Example:**

```rust
// commands/package.rs
#[tauri::command]
pub async fn package_search(
    query: String,
    provider: Option<String>,
    state: State<'_, Arc<RwLock<ProviderRegistry>>>,
) -> Result<Vec<PackageSummary>, String> {
    // Implementation
}
```

### core/ - Core Business Logic

**Purpose:** Core environment and package management logic

**Modules (16):**
- `environment.rs` - Environment version management
- `installer.rs` - Package installation logic
- `orchestrator.rs` - Operation orchestration
- `batch.rs` - Batch operations (with PackageSpec parsing)
- `shim.rs` - Shim creation for executables
- `custom_detection.rs` - Custom version detection rules
- `health_check.rs` - Environment and system health diagnostics
- `profiles.rs` - Environment configuration snapshot management
- `history.rs` - Installation history tracking
- `eol.rs` - End-of-life version tracking
- `project_env_detect.rs` - Project-level environment detection
- `backup.rs` - Backup and restore operations
- `terminal.rs` - Terminal profile and shell management
- `system_info.rs` - System information gathering
- `validation.rs` - Input validation utilities
- `mod.rs` - Module exports

### provider/ - Package Providers

**Purpose:** Implementations of package and environment providers

**Available Providers (55 total):**

**Environment Managers (version switching):**

| Provider | Platform | Description |
|----------|----------|-------------|
| `nvm` | Cross | Node.js version management |
| `fnm` | Cross | Fast Node.js manager (Rust) |
| `volta` | Cross | Hassle-free JavaScript tool manager |
| `pyenv` | Cross | Python version management |
| `rustup` | Cross | Rust toolchain management |
| `rbenv` | Cross | Ruby version management |
| `sdkman` | Cross | SDKMAN for Java/Kotlin/Gradle/Maven/Scala |
| `goenv` | Cross | Go version management (+ GoModProvider) |
| `phpbrew` | Cross | PHP version management |
| `deno` | Cross | Deno runtime management |
| `asdf` | Cross | Polyglot version manager |
| `mise` | Cross | Polyglot version manager (successor to rtx/asdf) |

**Language Package Managers:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `npm` | Cross | Node.js packages |
| `pnpm` | Cross | Fast Node.js package manager |
| `yarn` | Cross | Node.js package manager |
| `bun` | Cross | Bun JavaScript runtime & package manager |
| `pip` | Cross | Python packages |
| `uv` | Cross | Fast Python package installer |
| `poetry` | Cross | Python dependency management |
| `pipx` | Cross | Isolated Python CLI tools |
| `conda` | Cross | Conda/Mamba data science packages |
| `cargo` | Cross | Rust packages |
| `gem` | Cross | RubyGems packages |
| `bundler` | Cross | Ruby dependency management |
| `composer` | Cross | PHP packages |
| `dotnet` | Cross | .NET packages (NuGet) |

**System Package Managers:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `brew` | macOS | Homebrew package manager |
| `macports` | macOS | MacPorts package manager |
| `apt` | Linux | Debian/Ubuntu packages |
| `dnf` | Linux | Fedora packages |
| `pacman` | Linux | Arch packages |
| `zypper` | Linux | openSUSE packages |
| `apk` | Linux | Alpine packages |
| `snap` | Linux | Universal Linux packages |
| `flatpak` | Linux | Desktop application framework |
| `nix` | Linux/macOS | Nix package manager |
| `winget` | Windows | Windows package manager |
| `chocolatey` | Windows | Windows package manager |
| `scoop` | Windows | Windows package manager |

**C/C++ Package Managers:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `vcpkg` | Cross | Microsoft C++ package manager |
| `conan` | Cross | Conan 2.x C/C++ package manager |
| `xmake` | Cross | Xmake/Xrepo C/C++ package manager |

**Dart/Flutter:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `fvm` | Cross | Flutter Version Manager (Dart/Flutter SDK) |
| `pub_dev` | Cross | Dart Pub packages (pub.dev API) |

**Lua:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `luarocks` | Cross | LuaRocks Lua module manager |

**Zig:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `zig` | Cross | Zig version manager (ziglang.org) |

**C/C++ Toolchains (additional):**

| Provider | Platform | Description |
|----------|----------|-------------|
| `msvc` | Windows | MSVC / Visual Studio Build Tools detection (vswhere) |
| `msys2` | Windows | MSYS2 pacman package manager |

**Other Providers:**

| Provider | Platform | Description |
|----------|----------|-------------|
| `docker` | Cross | Container images |
| `podman` | Cross | Podman container images |
| `github` | Cross | GitHub Releases |
| `gitlab` | Cross | GitLab Releases |
| `psgallery` | Windows | PowerShell Gallery |
| `wsl` | Windows | Windows Subsystem for Linux |
| `git` | Cross | Git version management and repository inspection |
| `system` | Cross | System-installed runtime detection (27 types) |

**Provider Traits:**

```rust
// provider/traits.rs
#[async_trait]
pub trait Provider: Send + Sync {
    fn id(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    fn capabilities(&self) -> ProviderCapabilities;
    async fn is_available(&self) -> bool;
    async fn search(&self, query: &str) -> Result<Vec<PackageSummary>>;
    async fn install(&self, package: &PackageInstall) -> Result<InstallResult>;
    async fn uninstall(&self, package: &PackageRef) -> Result<()>;
    async fn list_installed(&self) -> Result<Vec<InstalledPackage>>;
}

#[async_trait]
pub trait EnvironmentProvider: Provider {
    async fn list_versions(&self) -> Result<Vec<Version>>;
    async fn current_version(&self) -> Result<Option<Version>>;
    async fn set_global_version(&self, version: &Version) -> Result<()>;
    async fn set_local_version(&self, version: &Version, path: &Path) -> Result<()>;
    async fn get_env_modifications(&self, version: &Version) -> Result<EnvModifications>;
}
```

### cache/ - Cache Management

**Purpose:** Download and metadata caching with SQLite backend

**Modules (10):**
- `mod.rs` - Cache manager
- `db.rs` - Legacy database
- `sqlite_db.rs` - SQLite database operations
- `download.rs` - Download caching
- `download_history.rs` - Download history persistence
- `metadata.rs` - Metadata caching
- `enhanced.rs` - Enhanced cache features
- `history.rs` - Cleanup history tracking
- `external.rs` - External cache management
- `migration.rs` - Cache migration utilities

### config/ - Configuration

**Purpose:** Application configuration and settings

**Modules:**
- `mod.rs` - Configuration types
- `settings.rs` - Settings management
- `manifest.rs` - Project manifests
- `lockfile.rs` - Dependency lockfiles

### platform/ - Platform Abstraction

**Purpose:** Cross-platform OS abstraction

**Modules (8):**
- `mod.rs` - Platform types
- `fs.rs` - File system operations
- `process.rs` - Process execution
- `network.rs` - Network operations
- `env.rs` - Environment variables
- `disk.rs` - Disk space + format_size/format_duration
- `paths.rs` - Platform-specific paths
- `permissions.rs` - Permission checking

### resolver/ - Dependency Resolution

**Purpose:** Version constraint resolution

**Modules (4):**
- `mod.rs` - Resolution orchestrator
- `pubgrub.rs` - PubGrub algorithm implementation
- `constraint.rs` - Version constraints
- `version.rs` - Version parsing and comparison

### download/ - Download Management

**Purpose:** Queue-based download manager with throttling

**Modules (8):**
- `mod.rs` - Module exports
- `manager.rs` - DownloadManager coordinator
- `queue.rs` - Concurrency control
- `task.rs` - State machine (queued→downloading→completed)
- `throttle.rs` - Token bucket speed limiter
- `state.rs` - Error types and state transitions
- `asset_picker.rs` - Platform-aware asset selection
- `history.rs` - Download history persistence

---

## Key Dependencies

### Cargo.toml Dependencies

```toml
[dependencies]
# Tauri
tauri = { version = "2.9", features = ["tray-icon", "image-png", "macos-private-api"] }
tauri-plugin-log = "2.8"
tauri-plugin-updater = "2"
tauri-plugin-stronghold = "2.3"
tauri-plugin-global-shortcut = "2"
tauri-plugin-autostart = "2"
tauri-plugin-notification = "2"
tauri-plugin-window-state = "2"
tauri-plugin-positioner = { version = "2", features = ["tray-icon"] }
tauri-plugin-cli = "2"
tauri-plugin-single-instance = "2"

# Serialization
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
serde_yaml = "0.9"
toml = "0.8"

# Async runtime
tokio = { version = "1.45", features = ["full"] }

# HTTP client
reqwest = { version = "0.12", features = ["json", "stream", "socks"] }

# Database
sqlx = { version = "0.8", features = ["runtime-tokio", "sqlite"] }

# Version parsing
semver = { version = "1.0", features = ["serde"] }

# Error handling
thiserror = "2.0"
anyhow = "1.0"

# Crypto/checksums
sha2 = "0.10"
sha1 = "0.10"
md-5 = "0.10"
hex = "0.4"

# Cross-platform paths
directories = "6.0"
dirs = "6.0"

# Utilities
chrono = { version = "0.4", features = ["serde"] }
uuid = { version = "1.0", features = ["v4", "serde"] }
futures = "0.3"
async-trait = "0.1"
tempfile = "3.20"
walkdir = "2.5"
zip = { version = "8.1", default-features = false, features = ["deflate"] }
tar = "0.4"
flate2 = "1"
xz2 = "0.1"
bzip2 = "0.5"
zstd = "0.13"
sevenz-rust2 = "0.20"
regex = "1.11"
which = "7.0"
once_cell = "1.19"
urlencoding = "2.1"

# Trash support (cross-platform recycle bin)
trash = "3"

# Plugin system (WASM runtime)
extism = "1.10"

# Plugin SDK: clipboard and notification support
arboard = "3"
notify-rust = "4"

# System information
sysinfo = "0.33"

# Window transparency effects (mica, acrylic, vibrancy)
window-vibrancy = "0.7"

# Windows APIs
[target.'cfg(windows)'.dependencies]
windows-sys = { version = "0.60", features = ["Win32_Storage_FileSystem", "Win32_UI_WindowsAndMessaging", "Win32_System_Console"] }
winreg = "0.55"
```

---

## Error Handling

Uses `thiserror` for structured errors:

```rust
// error.rs
use thiserror::Error;

#[derive(Error, Debug)]
pub enum CogniaError {
    #[error("Provider not available: {0}")]
    ProviderUnavailable(String),

    #[error("Package not found: {0}")]
    PackageNotFound(String),

    #[error("Installation failed: {0}")]
    InstallationFailed(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Network error: {0}")]
    Network(#[from] reqwest::Error),

    #[error("Plugin error: {0}")]
    PluginError(String),

    #[error("Vault error: {0}")]
    VaultError(String),

    #[error("Window effect error: {0}")]
    WindowEffectError(String),
}
```

---

## Configuration

### Tauri Configuration

**File:** `tauri.conf.json`

```json
{
  "productName": "CogniaLauncher",
  "version": "0.1.0",
  "identifier": "com.cognia.launcher",
  "build": {
    "frontendDist": "../out",
    "devUrl": "http://localhost:3000",
    "beforeDevCommand": "pnpm dev",
    "beforeBuildCommand": "pnpm build"
  },
  "plugins": {
    "updater": {
      "pubkey": "",
      "endpoints": []
    }
  }
}
```

The `plugins.updater` section enables the Tauri updater plugin. Currently configured with empty `pubkey` and `endpoints` for manual update server setup.

**File:** `capabilities/default.json`

Defines permissions including `updater:default`, `stronghold:default`, `global-shortcut:default`, `autostart:default`, `notification:default` for self-update, vault, shortcuts, autostart, and notification functionality.

### Build Configuration

**File:** `build.rs` - Tauri build script (standard)

---

## Testing

### Current Status

270+ Rust unit tests across provider files. Tests cover output parsing, version detection, and provider metadata.

```bash
cargo test              # Run all tests
cargo test winget       # Run tests for a specific provider
cargo test -- --nocapture  # Run with stdout output
```

### Quality Tools

- **rustfmt**: Code formatting
- **clippy**: Linting (recommended)

---

## Build & Development

### Development Commands

```bash
# Tauri dev mode
pnpm tauri dev

# Check Rust code
cargo check

# Format code
cargo fmt

# Run linter
cargo clippy

# Run tests
cargo test
```

### Build Output

- **Debug**: `src-tauri/target/debug/`
- **Release**: `src-tauri/target/release/`
- **Bundles**: `src-tauri/target/release/bundle/`

---

## Common Patterns

### Adding a New Command

1. Create handler in `src/commands/{module}.rs`:

```rust
#[tauri::command]
pub async fn my_command(
    param: String,
    state: State<'_, Arc<RwLock<ProviderRegistry>>>,
) -> Result<Response, String> {
    // Implementation
}
```

2. Export from `src/commands/mod.rs`:

```rust
pub use my_module::my_command;
```

3. Register in `src/lib.rs`:

```rust
.invoke_handler(tauri::generate_handler![
    // ... existing commands
    my_command,
])
```

4. Add TypeScript types in frontend `lib/tauri.ts`

### Adding a New Provider

1. Implement traits in `src/provider/{name}.rs`:

```rust
pub struct MyProvider;

#[async_trait]
impl Provider for MyProvider {
    fn id(&self) -> &'static str { "my-provider" }
    // ... implement required methods
}
```

2. Register in `src/provider/mod.rs` and `src/lib.rs`

---

## File Structure

```
src-tauri/
├── src/
│   ├── main.rs              # Entry point
│   ├── lib.rs               # Tauri builder, command registration (758 commands)
│   ├── error.rs             # Error types (CogniaError)
│   ├── tray.rs              # System tray (multi-language, notifications, autostart)
│   ├── commands/            # Tauri command handlers (37 modules)
│   │   ├── mod.rs
│   │   ├── environment.rs   # 53 env commands
│   │   ├── package.rs       # 17 package commands
│   │   ├── config.rs        # 16 config commands
│   │   ├── cache.rs         # 44 cache commands
│   │   ├── batch.rs         # 12 batch commands
│   │   ├── download.rs      # 38 download commands
│   │   ├── wsl.rs           # 58 WSL commands (Windows only)
│   │   ├── custom_detection.rs # 17 custom detection commands
│   │   ├── gitlab.rs        # 22 GitLab commands
│   │   ├── git.rs           # 145 git commands
│   │   ├── github.rs        # 15 GitHub commands
│   │   ├── shim.rs          # 10 shim/PATH commands
│   │   ├── profiles.rs      # 11 profile commands
│   │   ├── launch.rs        # 6 launch/exec commands
│   │   ├── log.rs           # 10 log commands
│   │   ├── health_check.rs  # 5 health check commands
│   │   ├── search.rs        # 3 search commands
│   │   ├── updater.rs       # 2 self-update commands
│   │   ├── manifest.rs      # 2 manifest commands
│   │   ├── fs_utils.rs      # 1 fs utility command
│   │   ├── backup.rs        # 10 backup commands
│   │   ├── envvar.rs        # 20 envvar commands
│   │   ├── plugin.rs        # 20 plugin commands
│   │   ├── terminal.rs      # 23 terminal commands
│   │   ├── toolbox.rs       # 6 toolbox commands
│   │   ├── diagnostic.rs    # 6 diagnostic commands
│   │   ├── feedback.rs      # 6 feedback commands
│   │   ├── secrets.rs       # 5 secrets commands
│   │   ├── window_effect.rs # 3 window effect commands
│   │   ├── brew.rs          # 16 Homebrew commands
│   │   ├── conda.rs         # 13 Conda commands
│   │   ├── macports.rs      # 10 MacPorts commands
│   │   ├── pipx.rs          # 7 pipx commands
│   │   ├── poetry.rs        # 9 Poetry commands
│   │   ├── uv.rs            # 21 uv commands
│   │   ├── winget.rs        # 14 winget commands
│   │   └── xmake.rs         # 11 Xmake commands
│   ├── core/                # Core business logic (16 modules)
│   │   ├── mod.rs
│   │   ├── environment.rs   # Environment version management
│   │   ├── installer.rs     # Package installation logic
│   │   ├── orchestrator.rs  # Operation orchestration
│   │   ├── batch.rs         # Batch operations + PackageSpec parsing
│   │   ├── shim.rs          # Shim creation for executables
│   │   ├── custom_detection.rs # Custom version detection rules
│   │   ├── health_check.rs  # Environment and system diagnostics
│   │   ├── profiles.rs      # Configuration snapshot management
│   │   ├── history.rs       # Installation history tracking
│   │   ├── eol.rs           # End-of-life version tracking
│   │   ├── project_env_detect.rs # Project-level environment detection
│   │   ├── backup.rs        # Backup and restore operations
│   │   ├── terminal.rs      # Terminal profile and shell management
│   │   ├── system_info.rs   # System information gathering
│   │   └── validation.rs    # Input validation utilities
│   ├── provider/            # Provider implementations (55 + 6 infra)
│   │   ├── mod.rs           # Module exports
│   │   ├── traits.rs        # Provider/EnvironmentProvider/SystemPackageProvider traits
│   │   ├── api.rs           # PackageApiClient (PyPI/npm/crates.io mirrors)
│   │   ├── registry.rs      # Platform-aware provider registration
│   │   ├── node_base.rs     # Shared Node.js utilities + split_name_version
│   │   ├── system.rs        # System runtime detection (27 types)
│   │   └── ... (55 provider .rs files)
│   ├── cache/               # Cache management (10 modules)
│   │   ├── mod.rs
│   │   ├── db.rs            # Legacy database
│   │   ├── sqlite_db.rs     # SQLite database operations
│   │   ├── download.rs      # Download caching
│   │   ├── download_history.rs # Download history persistence
│   │   ├── metadata.rs      # Metadata caching
│   │   ├── enhanced.rs      # Enhanced cache features
│   │   ├── history.rs       # Cleanup history tracking
│   │   ├── external.rs      # External cache management
│   │   └── migration.rs     # Cache migration utilities
│   ├── config/              # Configuration
│   │   ├── mod.rs
│   │   ├── settings.rs      # Settings management
│   │   ├── manifest.rs      # Project manifests
│   │   └── lockfile.rs      # Dependency lockfiles
│   ├── download/            # Download management (8 modules)
│   │   ├── mod.rs
│   │   ├── manager.rs       # DownloadManager coordinator
│   │   ├── queue.rs         # Concurrency control
│   │   ├── task.rs          # State machine (queued→downloading→completed)
│   │   ├── throttle.rs      # Token bucket speed limiter
│   │   ├── state.rs         # Error types and state transitions
│   │   ├── asset_picker.rs  # Platform-aware asset selection
│   │   └── history.rs       # Download history persistence
│   ├── platform/            # Platform abstraction (8 modules)
│   │   ├── mod.rs
│   │   ├── fs.rs            # File system operations
│   │   ├── process.rs       # Process execution
│   │   ├── network.rs       # Network operations
│   │   ├── env.rs           # Environment variables
│   │   ├── disk.rs          # Disk space + format_size/format_duration
│   │   ├── paths.rs         # Platform-specific paths
│   │   └── permissions.rs   # Permission checking
│   └── resolver/            # Dependency resolution (4 modules)
│       ├── mod.rs
│       ├── pubgrub.rs       # PubGrub algorithm
│       ├── constraint.rs    # Version constraints
│       └── version.rs       # Version parsing and comparison
├── Cargo.toml               # Rust dependencies
├── Cargo.lock               # Lock file
├── build.rs                 # Build script
├── tauri.conf.json          # Tauri configuration
├── CLAUDE.md                # This file
├── capabilities/            # Tauri capability permissions
│   └── default.json
└── icons/                   # App icons
```

---

## Troubleshooting

### Common Build Errors

**"Rust toolchain not found"**
```bash
# Install Rust via rustup
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source ~/.cargo/env
```

**"error: linking with `cc` failed" (Windows)**
- Install Visual Studio Build Tools with C++ workload
- Or use: `rustup default stable-x86_64-pc-windows-msvc`

**"error: failed to run custom build command for `tauri`"**
```bash
# Clean and rebuild
cargo clean
pnpm tauri build
```

### Runtime Issues

**"Provider not available" errors**
- Check if required tools are installed (node, python, etc.)
- Use `pnpm tauri dev` and check browser console for errors

**Debug logging**
```rust
// Enable verbose logging in src/lib.rs
.setup(|app| {
    // Check app data dir for logs
    Ok(())
})
```

**Database locked errors**
- Close any running instances of the app
- Delete `~/.cognia/cache.db` if corrupted

---

## Related Documentation

- [Provider System Spec](../openspec/specs/provider-system/spec.md)
- [Platform Abstraction Spec](../openspec/specs/platform-abstraction/spec.md)
- [Package Installation Spec](../openspec/specs/package-installation/spec.md)
- [Dependency Resolution Spec](../openspec/specs/dependency-resolution/spec.md)
