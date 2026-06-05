import { SETTINGS_DEFAULTS, getDefaultValue } from './settings-defaults';
import { SETTINGS_REGISTRY } from './settings-registry';

describe('SETTINGS_DEFAULTS', () => {
  it('covers every auto-rendered registry key', () => {
    const autoKeys = SETTINGS_REGISTRY.filter((s) => s.render !== 'custom').map(
      (s) => s.key,
    );
    const missing = autoKeys.filter((key) => SETTINGS_DEFAULTS[key] === undefined);
    expect(missing).toEqual([]);
  });

  it('only contains keys that are config-shaped (dot notation)', () => {
    Object.keys(SETTINGS_DEFAULTS).forEach((key) => {
      expect(key).toMatch(/^[a-z_]+\.[a-z_]+$/);
    });
  });

  it('preserves the literals previously hardcoded in section components', () => {
    // Extracted verbatim from the former `|| "x"` fallbacks — behavior must not change.
    expect(SETTINGS_DEFAULTS['general.parallel_downloads']).toBe('4');
    expect(SETTINGS_DEFAULTS['general.min_install_space_mb']).toBe('100');
    expect(SETTINGS_DEFAULTS['general.package_download_threshold_mb']).toBe('50');
    expect(SETTINGS_DEFAULTS['general.metadata_cache_ttl']).toBe('3600');
    expect(SETTINGS_DEFAULTS['general.resolve_strategy']).toBe('latest');
    expect(SETTINGS_DEFAULTS['general.cache_max_size']).toBe(String(5 * 1024 * 1024 * 1024));
    expect(SETTINGS_DEFAULTS['network.timeout']).toBe('30');
    expect(SETTINGS_DEFAULTS['network.retries']).toBe('3');
    expect(SETTINGS_DEFAULTS['network.proxy']).toBe('');
    expect(SETTINGS_DEFAULTS['mirrors.npm']).toBe('https://registry.npmjs.org');
    expect(SETTINGS_DEFAULTS['mirrors.pypi']).toBe('https://pypi.org/simple');
    expect(SETTINGS_DEFAULTS['mirrors.crates']).toBe('https://crates.io');
    expect(SETTINGS_DEFAULTS['mirrors.go']).toBe('https://proxy.golang.org');
    expect(SETTINGS_DEFAULTS['backup.auto_backup_interval_hours']).toBe('24');
    expect(SETTINGS_DEFAULTS['backup.max_backups']).toBe('10');
    expect(SETTINGS_DEFAULTS['backup.retention_days']).toBe('30');
    expect(SETTINGS_DEFAULTS['startup.max_concurrent_scans']).toBe('6');
    expect(SETTINGS_DEFAULTS['startup.startup_timeout_secs']).toBe('30');
  });

  it('encodes switch truthiness matching the former component semantics', () => {
    // `!== "false"` (default on) → "true"; `=== "true"` (default off) → "false".
    expect(SETTINGS_DEFAULTS['general.auto_update_metadata']).toBe('true');
    expect(SETTINGS_DEFAULTS['general.auto_clean_cache']).toBe('true');
    expect(SETTINGS_DEFAULTS['general.cache_monitor_external']).toBe('false');
    expect(SETTINGS_DEFAULTS['security.allow_http']).toBe('false');
    expect(SETTINGS_DEFAULTS['security.verify_certificates']).toBe('true');
    expect(SETTINGS_DEFAULTS['security.allow_self_signed']).toBe('false');
    expect(SETTINGS_DEFAULTS['startup.scan_environments']).toBe('true');
    expect(SETTINGS_DEFAULTS['startup.scan_packages']).toBe('true');
    expect(SETTINGS_DEFAULTS['startup.integrity_check']).toBe('true');
    expect(SETTINGS_DEFAULTS['backup.auto_backup_enabled']).toBe('false');
    expect(SETTINGS_DEFAULTS['shortcuts.enabled']).toBe('true');
  });
});

describe('getDefaultValue', () => {
  it('returns the default for known keys', () => {
    expect(getDefaultValue('general.parallel_downloads')).toBe('4');
  });

  it('returns undefined for unknown keys', () => {
    expect(getDefaultValue('nonexistent.key')).toBeUndefined();
  });
});

describe('registry defaultValue injection', () => {
  it('injects defaults into auto-rendered registry definitions', () => {
    const def = SETTINGS_REGISTRY.find((s) => s.key === 'general.parallel_downloads');
    expect(def?.defaultValue).toBe('4');
  });

  it('injects defaults into custom-rendered rows too (recorder shortcuts)', () => {
    const def = SETTINGS_REGISTRY.find((s) => s.key === 'shortcuts.toggle_window');
    expect(def?.defaultValue).toBe('CmdOrCtrl+Shift+Space');
  });

  it('leaves keys without static defaults undefined', () => {
    const def = SETTINGS_REGISTRY.find(
      (s) => s.key === 'provider_settings.disabled_providers',
    );
    expect(def?.defaultValue).toBeUndefined();
  });
});
