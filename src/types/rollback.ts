/**
 * Rollback-related types for the GitHub Actions Deployment Control Plane.
 */

import type { DeploymentTarget } from "./deployment.js";

/** Rollback operation status */
export type RollbackStatus = "pending" | "in_progress" | "success" | "failure";

/** Result of a rollback safety check */
export interface RollbackSafetyCheck {
  /** Whether the rollback is considered safe */
  safe: boolean;
  /** Warning messages if any concerns */
  warnings: string[];
  /** Blocking errors that prevent rollback */
  errors: string[];
  /** Whether the target deployment includes a migration */
  hasMigration: boolean;
  /** Whether the migration is reversible (if applicable) */
  migrationReversible?: boolean;
}

/** Parameters for initiating a rollback */
export interface RollbackParams {
  /** ID of the deployment to roll back to */
  targetDeploymentId: string;
  /** Environment to roll back */
  environment: string;
  /** GitHub username initiating the rollback */
  initiatedBy: string;
  /** Whether to skip safety checks (requires elevated permissions) */
  skipSafetyChecks?: boolean;
  /** Optional reason for the rollback */
  reason?: string;
}

/** Represents a rollback operation */
export interface RollbackOperation {
  /** Unique identifier for this rollback */
  id: string;
  /** ID of the deployment being rolled back from */
  fromDeploymentId: string;
  /** ID of the deployment being rolled back to */
  toDeploymentId: string;
  /** Target environment */
  environment: string;
  /** Who initiated the rollback */
  initiatedBy: string;
  /** Current status */
  status: RollbackStatus;
  /** ISO 8601 timestamp of rollback initiation */
  timestamp: string;
  /** Reason provided for the rollback */
  reason?: string;
  /** Workflow run ID for the rollback deployment */
  workflowRunId?: number;
  /** Error message if rollback failed */
  errorMessage?: string;
}

/** Parameters for triggering a workflow dispatch */
export interface WorkflowDispatchParams {
  /** Repository owner */
  owner: string;
  /** Repository name */
  repo: string;
  /** Workflow file path */
  workflowPath: string;
  /** Git ref to deploy */
  ref: string;
  /** Workflow inputs */
  inputs?: Record<string, string>;
}

/** Deployment group for coordinated rollbacks */
export interface DeploymentGroup {
  /** Unique identifier for the group */
  id: string;
  /** Human-readable name */
  name: string;
  /** Description of what this group represents */
  description: string;
  /** Component IDs included in this group */
  componentIds: string[];
  /** Target types included */
  targets: DeploymentTarget[];
}

/** Result of attempting a group rollback */
export interface GroupRollbackResult {
  /** Group being rolled back */
  groupId: string;
  /** Overall status */
  status: RollbackStatus;
  /** Individual component rollback results */
  componentResults: ComponentRollbackResult[];
  /** Warnings about partial rollback risks */
  warnings: string[];
}

/** Result of rolling back a single component */
export interface ComponentRollbackResult {
  /** Component/deployment ID */
  componentId: string;
  /** Status of this component's rollback */
  status: RollbackStatus;
  /** Error message if failed */
  errorMessage?: string;
}
