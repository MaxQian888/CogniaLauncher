/**
 * Multi-project workspace + shell-integration types — IPC contracts mirroring
 * the Rust backend (serde rename_all = "camelCase", so all keys are camelCase).
 *
 * Manifest lifecycle types (apply/check/scope) are NOT redefined here — they
 * live in `@/types/manifest` and are reused verbatim by the project surfaces.
 */

/**
 * Loose shell identifier. The backend returns arbitrary shell id strings, so
 * `shell` stays `string` everywhere; this union is only a convenience for
 * narrowing known kinds when rendering icons / notes.
 */
export type ShellKind =
  | 'bash'
  | 'zsh'
  | 'fish'
  | 'powershell'
  | 'cmd'
  | 'unknown';

/** One environment the backend detected for a tracked project. */
export interface TrackedEnvSnapshot {
  envType: string;
  version: string;
  source: string;
  sourceType: string;
}

/** A project the user is tracking in the workspace registry. */
export interface TrackedProject {
  path: string;
  name: string;
  detected: TrackedEnvSnapshot[];
  activeProfile: string | null;
  lastAppliedLockHash: string | null;
  hasManifest: boolean;
  addedAt: string;
  lastSeen: string;
}

/** Generated shell snippet for a given shell, with marker fences. */
export interface HookSnippet {
  shell: string;
  snippet: string;
  markerBegin: string;
  markerEnd: string;
}

/** Install state of the shell hook for one shell. */
export interface HookInstallStatus {
  shell: string;
  configPath: string | null;
  installed: boolean;
  supported: boolean;
  note: string | null;
}

/** One activation/shell-integration diagnostic check. */
export interface DoctorCheck {
  id: string;
  /** "ok" | "warn" | "error". */
  level: string;
  title: string;
  detail: string;
}

/** Aggregated activation diagnostics ("doctor"). */
export interface ShellIntegrationReport {
  checks: DoctorCheck[];
  /** Worst level across checks: "ok" | "warn" | "error". */
  overall: string;
}

/**
 * A project's cognia.toml declares a security surface (hooks and/or an `[env]`
 * block) that is not trusted at its current content. Auto-activation skipped
 * all environment changes until the user reviews and grants trust.
 */
export interface ProjectTrustPrompt {
  manifestPath: string;
  /** Unified security hash the grant is keyed by. */
  securityHash: string;
  /** "needs_confirm" (never trusted) or "changed" (edited since the grant). */
  reason: string;
  /** Hook commands the manifest would run on apply. */
  commands: string[];
  /** Variable names the `[env]` block would inject (values omitted). */
  envKeys: string[];
  /** Variable names the `[env]` block would explicitly unset (`KEY = false`). */
  unsetKeys: string[];
  /** Variable names whose value is a template evaluated on activation. */
  templatedKeys: string[];
  /** Variable names (or `_path` entries) that run a shell command via
   * `exec(...)` on activation — the highest-risk items to review. */
  execKeys: string[];
  /** Dotenv files the `[env]` block would load. */
  dotenvFiles: string[];
  /** Directories the `[env]` block would prepend to PATH. */
  pathAdditions: string[];
  /** `[env]._venv` declarations (human-readable), e.g. `.venv (create, python 3.12)`. */
  venvs?: string[];
  /** `[tasks]` command lines (`name: cmd`) — tasks run arbitrary commands. */
  tasks?: string[];
}

/**
 * Trust status of a project's cognia.toml. `noManifest` = no cognia.toml found;
 * `noSecurity` = manifest exists but declares no hooks/`[env]` (no grant needed).
 */
export type ProjectTrustStatus =
  | 'trusted'
  | 'needs_confirm'
  | 'changed'
  | 'no_manifest'
  | 'no_security';

/** Trust evaluation for a project, returned by `project_trust_status`. */
export interface ProjectTrustInfo {
  status: ProjectTrustStatus;
  prompt?: ProjectTrustPrompt | null;
}

/** Result of resolving the active directory hook for a `cwd`. */
export interface HookResolveOutput {
  shell: string;
  script: string;
  activeDir: string | null;
  activated: string[];
  /** Set when the directory's cognia.toml is untrusted/changed (no activation). */
  trustRequired?: ProjectTrustPrompt | null;
}

/** One manifest layer in the config-chain report. */
export interface ConfigChainLayer {
  path: string;
  dir: string;
  /** `project` | `local`. */
  kind: 'project' | 'local';
  /** `trusted` | `needs_confirm` | `changed` | `no_security`. */
  trust: 'trusted' | 'needs_confirm' | 'changed' | 'no_security';
}

/** One effective key with the layer file that decided it. */
export interface ChainProvenanceEntry {
  name: string;
  /** Effective value ([env] values are redaction-masked by name). */
  value: string;
  layerPath: string;
}

/**
 * "Why is this active" report for a directory (mise `cfg` equivalent):
 * layers with trust states, parse errors, and per-key provenance.
 */
export interface ConfigChainReport {
  configRoot?: string | null;
  layers: ConfigChainLayer[];
  errors: ChainProvenanceEntry[];
  environments: ChainProvenanceEntry[];
  envVars: ChainProvenanceEntry[];
  tasks: ChainProvenanceEntry[];
  aliases: ChainProvenanceEntry[];
  /** Hooks per layer (name = hook kind); concatenated across layers. */
  hooks: ChainProvenanceEntry[];
}
