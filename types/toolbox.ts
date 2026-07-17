/**
 * Toolbox Types for CogniaLauncher
 * Plugin-style developer tool system with registry pattern
 */

// ============================================================================
// Tool Categories
// ============================================================================

/** Tool category identifiers (inspired by DevToys PredefinedCommonToolGroupNames) */
export type ToolCategory =
  | 'converters'
  | 'encoders'
  | 'formatters'
  | 'generators'
  | 'text'
  | 'network'
  | 'graphics'
  | 'developer'
  | 'system'
  | 'data'
  | 'crypto'
  | 'math'
  | 'web';

/** Category metadata for navigation display */
export interface ToolCategoryMeta {
  id: ToolCategory;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  color: string;
}

/** Virtual category for navigation (includes special groups) */
export type ToolCategoryFilter = ToolCategory | 'all' | 'favorites' | 'recent' | 'most-used';

// ============================================================================
// Data Types (for smart-detection + cross-tool forwarding)
// ============================================================================

/**
 * Logical content shapes a tool can consume or produce. Used by the central
 * smart-detection registry (input -> candidate tools) and the cross-tool
 * "send output to..." matcher (producesDataType -> acceptedDataTypes). Inspired
 * by DevToys' IDataTypeDetector + DataTypeName model.
 */
export const TOOL_DATA_TYPES = [
  'text',
  'json',
  'jwt',
  'base64',
  'base64url',
  'hex',
  'url',
  'uuid',
  'unix-timestamp',
  'iso-datetime',
  'yaml',
  'xml',
  'csv',
  'toml',
  'color',
  'number',
  'markdown',
  'html',
] as const;

export type ToolDataType = (typeof TOOL_DATA_TYPES)[number];

// ============================================================================
// Smart detection (DevToys IDataTypeDetector model)
// ============================================================================

/** A detected content type with a confidence score (0..1, higher = more specific). */
export interface DetectionResult {
  dataType: ToolDataType;
  /** 0..1 — higher means a more specific/confident match. */
  confidence: number;
}

/** A tool suggestion derived from detecting an input's content type. */
export interface ToolSuggestion {
  toolId: string;
  dataType: ToolDataType;
  confidence: number;
}

// ============================================================================
// Tool Definition
// ============================================================================

/** Props passed to every tool component */
export interface ToolComponentProps {
  className?: string;
}

/** Tool definition interface (inspired by IT-Tools defineTool + DevToys GuiToolMetadata) */
export interface ToolDefinition {
  id: string;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  category: ToolCategory;
  keywords: string[];
  capabilityDeclarations?: string[];
  component: () => Promise<{ default: React.ComponentType<ToolComponentProps> }>;
  createdAt?: Date;
  author?: string;
  version?: string;
  requiresTauri?: boolean;
  isBeta?: boolean;
  /** Input content types this tool handles (smart-detect + forward-target match). Non-empty implies the tool can receive forwarded/clipboard input. */
  acceptedDataTypes?: ToolDataType[];
  /** Primary output content type (forward-source match / recipe chaining). */
  producesDataType?: ToolDataType;
  /** Host hint: debounced live recompute vs explicit run. */
  execution?: 'live' | 'manual';
  /** One-click "Load example" payload — language-neutral data, NOT an i18n key. */
  sampleInput?: string;
  /** Tool ids to pin first in the "Send output to..." menu. */
  suggestedNext?: string[];
  /** Exempt this tool's output from I/O history by default (e.g. password generator). */
  sensitiveOutput?: boolean;
}

/** Extended tool definition with computed properties */
export interface ToolDefinitionWithMeta extends ToolDefinition {
  readonly isNew: boolean;
}

// ============================================================================
// Execution lifecycle
// ============================================================================

export type ToolExecutionErrorKind =
  | 'validation'
  | 'runtime'
  | 'timeout'
  | 'permission_denied'
  | 'cancelled';

export interface ToolExecutionError {
  kind: ToolExecutionErrorKind;
  message: string;
}

// ============================================================================
// Backend-assisted tool payloads
// ============================================================================

/** Structured X.509 certificate details from the `toolbox_decode_certificate` command. */
export interface CertificateInfo {
  subject: string;
  issuer: string;
  serialNumber: string;
  version: number;
  notBefore: string;
  notAfter: string;
  isExpired: boolean;
  isSelfSigned: boolean;
  signatureAlgorithm: string;
  publicKeyAlgorithm: string;
  publicKeyBits: number | null;
  subjectAltNames: string[];
  keyUsage: string[];
  fingerprintSha1: string;
  fingerprintSha256: string;
}

export type ToolProgressPhase = 'running' | 'complete' | 'failed' | 'cancelled';

export interface ToolProgressEvent {
  toolId: string;
  executionId: string;
  phase: ToolProgressPhase;
  progress?: number;
  message?: string;
  error?: ToolExecutionError;
}
