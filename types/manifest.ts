/**
 * Declarative manifest + lockfile types — IPC contracts mirroring
 * src-tauri/src/config/{manifest,lockfile} and core/manifest_engine.rs.
 */

// ============================================================================
// Scope
// ============================================================================

export type ManifestScope =
  | { kind: 'project'; dir: string }
  | { kind: 'global' }
  | { kind: 'custom'; manifest_path: string };

export interface ManifestPaths {
  manifest_path: string;
  lock_path: string;
  manifest_exists: boolean;
  lock_exists: boolean;
}

// ============================================================================
// Manifest document
// ============================================================================

export interface ManifestProjectInfo {
  name?: string | null;
  version?: string | null;
  description?: string | null;
}

export interface ManifestEnvironmentSpec {
  version: string;
  provider?: string | null;
  components?: string[];
  targets?: string[];
}

export interface ManifestDetailedPackageDep {
  name: string;
  version?: string | null;
  provider?: string | null;
  optional?: boolean;
  platforms?: string[];
}

/** `"name"` shorthand or a detailed table. */
export type ManifestPackageDep = string | ManifestDetailedPackageDep;

/**
 * Serialized cognia.toml `[env]` block. Mirrors the backend's TOML-shaped
 * encoding: static `KEY = "value"` entries (string), an explicit unset as
 * `KEY = false` (boolean), plus reserved `_files` (dotenv files) and `_path`
 * (PATH additions) as string arrays, and `_venv` (auto-venv declaration) as a
 * string shorthand or a {@link ManifestVenvConfig} table.
 */
export type ManifestEnvConfig = Record<
  string,
  string | string[] | boolean | ManifestVenvConfig
>;

/** `[env]._venv` table shape (mise `_.python.venv` parity). */
export interface ManifestVenvConfig {
  /** Venv directory, resolved against the declaring layer's directory. */
  path: string;
  /** Create the venv when missing (default false: activate-only). */
  create?: boolean;
  /** Python version/interpreter hint (`uv venv --python X`). */
  python?: string | null;
  /** Extra arguments for `uv venv`. */
  uv_args?: string[];
  /** Extra arguments for `python -m venv`. */
  python_args?: string[];
}

/** Reserved `[env]` key for dotenv files. */
export const MANIFEST_ENV_FILES_KEY = '_files';
/** Reserved `[env]` key for PATH additions. */
export const MANIFEST_ENV_PATH_KEY = '_path';
/** Reserved `[env]` key for the auto-venv declaration. */
export const MANIFEST_ENV_VENV_KEY = '_venv';

/** One `[tasks.<name>]` definition (string / string-array shorthands allowed). */
export type ManifestTaskConfig =
  | string
  | string[]
  | {
      run?: string | string[];
      description?: string | null;
      aliases?: string[];
      depends?: string[];
      depends_post?: string[];
      wait_for?: string[];
      env?: Record<string, string>;
      dir?: string | null;
      sources?: string[];
      outputs?: string[];
      hide?: boolean;
      quiet?: boolean;
      platforms?: string[];
      shell?: string | null;
    };

export interface ManifestDocument {
  manifest_version: number;
  project: ManifestProjectInfo;
  environments: Record<string, ManifestEnvironmentSpec | string>;
  packages: ManifestPackageDep[];
  /** Project `[env]` block (static vars + `_files` + `_path` + `_venv`). */
  env?: ManifestEnvConfig;
  /** Project task definitions (mise `[tasks]` parity). */
  tasks?: Record<string, ManifestTaskConfig>;
  /** Variable-name globs whose values are masked in surfaced output. */
  redactions?: string[];
  meta?: { bookmarks?: string[] };
}

// ============================================================================
// Lockfile document
// ============================================================================

export type ChecksumSource = 'provider' | 'api' | 'artifact' | 'computed';

export interface LockedPackage {
  name: string;
  version: string;
  provider: string;
  checksum?: { sha256?: string | null; sha512?: string | null } | null;
  checksum_source?: ChecksumSource | null;
  source?: { github?: string | null; tag?: string | null; url?: string | null } | null;
  artifacts?: Record<string, { url: string; checksum: { sha256?: string | null; sha512?: string | null } }>;
  resolved_at: string;
}

export interface LockfileDocument {
  lockfile_version: number;
  generated_at: string;
  generated_by: string;
  environments: Record<
    string,
    {
      version: string;
      provider: string;
      /** Download artifact provenance (direct-download providers only). */
      artifact?: {
        url: string;
        checksum: { sha256?: string | null; sha512?: string | null };
      } | null;
      resolved_at: string;
    }
  >;
  packages: LockedPackage[];
  dependency_graph_hash?: string | null;
  /** Manifest config hash recorded at lock time (v2+; None on old locks). */
  config_hash?: string | null;
}

// ============================================================================
// Lifecycle reports
// ============================================================================

export type CheckEntryStatus =
  | 'satisfied'
  | 'missing'
  | 'outdated'
  | 'extraneous'
  | 'incompatible';

export interface ManifestCheckEntry {
  name: string;
  provider: string | null;
  required_version: string | null;
  installed_version: string | null;
  locked_version: string | null;
  status: CheckEntryStatus;
  reason?: string | null;
  optional: boolean;
}

export interface ManifestCheckReport {
  entries: ManifestCheckEntry[];
  satisfied: number;
  missing: number;
  outdated: number;
  extraneous: number;
  incompatible: number;
  drift: boolean;
  /** Manifest-vs-lock config hash comparison (null = not computable). */
  config_hash_matched?: boolean | null;
}

export interface ManifestDumpOptions {
  providers?: string[] | null;
  include_versions?: boolean;
  merge?: boolean;
}

export interface ManifestApplyOptions {
  update?: boolean;
  profile?: string | null;
  dry_run?: boolean;
  /** Frozen (CI) mode: fail on any lockfile drift, never re-resolve. */
  frozen?: boolean;
}

// ============================================================================
// Lockfile verification (mirrors core/manifest_verify.rs)
// ============================================================================

export type ManifestVerificationKind =
  | 'checksum_verified'
  | 'version_pinned'
  | 'checksum_missing'
  | 'skipped';

export interface ManifestVerificationEntry {
  name: string;
  provider: string | null;
  expected_version: string | null;
  actual_version: string | null;
  expected_sha256: string | null;
  actual_sha256: string | null;
  kind: ManifestVerificationKind;
  ok: boolean;
  reason?: string | null;
}

// ============================================================================
// Hooks & trust (mirrors core/manifest_hooks.rs + core/manifest_trust.rs)
// ============================================================================

export type ManifestTrustStatus = 'trusted' | 'needs_confirm' | 'changed';

/** Returned by manifest_trust_status for the trust dialog. */
export interface ManifestTrustStatusReport {
  manifest_path: string;
  hooks_present: boolean;
  hooks_hash: string;
  commands: string[];
  status: ManifestTrustStatus;
}

/** Prompt embedded in an apply report when hooks need a trust grant. */
export interface ManifestTrustPrompt {
  manifest_path: string;
  hooks_hash: string;
  commands: string[];
  reason: 'untrusted' | 'changed';
}

/** Outcome of one executed manifest hook. */
export interface ManifestHookOutcome {
  command: string;
  success: boolean;
  skipped: boolean;
  downgraded: boolean;
  exit_code: number | null;
  stdout: string;
  stderr: string;
}

export interface ManifestApplyReport {
  planned: string[];
  result: import('./tauri').BatchResult | null;
  environments_applied: string[];
  environment_errors: string[];
  /** Environments declared only for other platforms (info-level). */
  environments_skipped: string[];
  /** Set when hooks need a trust grant first — the run performed nothing. */
  trust_required?: ManifestTrustPrompt | null;
  /** Per-hook outcomes from this run. */
  hook_outcomes?: ManifestHookOutcome[];
  /** Set when a non-downgraded hook failed (operation aborted there). */
  hook_failure?: string | null;
  /** Custom packages realized by this run (`name@version`). */
  custom_installed?: string[];
  /** Per-custom-package failures (install or missing binaries). */
  custom_errors?: string[];
  /** Manifest-vs-lock config hash comparison (null = not computable). */
  config_hash_matched: boolean | null;
  /** Tier A/B verification outcomes for realized installs. */
  verifications?: ManifestVerificationEntry[];
  /** Whether this run enforced frozen semantics. */
  frozen: boolean;
  lock_written: boolean;
  dry_run: boolean;
}

export interface ManifestCleanupOptions {
  force?: boolean;
  profile?: string | null;
}

export interface ManifestCleanupCandidate {
  name: string;
  version: string;
  provider: string;
}

export interface ManifestCleanupReport {
  candidates: ManifestCleanupCandidate[];
  removed: string[];
  errors: string[];
  dry_run: boolean;
}
