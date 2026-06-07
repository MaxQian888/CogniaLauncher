/**
 * Operation queue types — IPC contracts mirroring
 * src-tauri/src/core/operation_queue.rs.
 *
 * This module must not import from hooks/components (types are the
 * dependency root).
 */

import type { PackageInstallOptions } from './tauri';

export type OperationKind = 'install' | 'uninstall' | 'update';

export type OperationStatus =
  | 'in_queue'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'interrupted';

export type RetryMode =
  | 'retry'
  | 'retry_as_admin'
  | 'retry_interactive'
  | 'retry_skip_integrity';

export interface OperationAttempt {
  attempt: number;
  started_at: string;
  finished_at: string | null;
  status: OperationStatus;
  error?: string | null;
  retry_mode?: RetryMode | null;
}

export interface Operation {
  /** Stable across retries. */
  id: string;
  kind: OperationKind;
  provider?: string | null;
  package: string;
  version?: string | null;
  global: boolean;
  force: boolean;
  install_options: PackageInstallOptions;
  status: OperationStatus;
  error?: string | null;
  /** Version actually installed (from the provider receipt). */
  resolved_version?: string | null;
  attempts: OperationAttempt[];
  created_at: string;
  updated_at: string;
}

export interface EnqueueRequest {
  /** "provider:name@version" spec (PackageSpec syntax). */
  spec: string;
  kind: OperationKind;
  global?: boolean;
  force?: boolean;
}

/** Payload of the "operation-queue-changed" event (full snapshot). */
export interface OperationQueueChangedEvent {
  operations: Operation[];
}

/** Payload of the "operation-progress" event. */
export interface OperationProgressEvent {
  operationId: string;
  package: string;
  stage: string;
  progressPercent: number;
  message: string;
  downloadedBytes: number;
  totalBytes: number | null;
}

/** Props of the operation center row component. */
export interface OperationRowProps {
  operation: Operation;
  progress?: OperationProgressEvent;
  onCancel: (id: string) => void;
  onRetry: (id: string, mode: RetryMode) => void;
  onPromote: (id: string) => void;
  onDemote: (id: string) => void;
}

/** Non-terminal statuses count toward the operation center badge. */
export function isTerminalOperationStatus(status: OperationStatus): boolean {
  return (
    status === 'succeeded' ||
    status === 'failed' ||
    status === 'canceled' ||
    status === 'interrupted'
  );
}
