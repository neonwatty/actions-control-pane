/**
 * Core deployment types for the GitHub Actions Deployment Control Plane.
 */

/** Deployment target infrastructure types */
export type DeploymentTarget = "kubernetes" | "lambda" | "database";

/** Deployment status states */
export type DeploymentStatus = "pending" | "in_progress" | "success" | "failure" | "rolled_back";

/** Health status for deployed components */
export type HealthStatus = "healthy" | "degraded" | "unhealthy" | "unknown";

/** Represents a single deployment record */
export interface Deployment {
  /** Unique identifier for this deployment */
  id: string;
  /** Git tag or commit SHA */
  ref: string;
  /** Target environment (e.g., staging, production) */
  environment: string;
  /** GitHub Actions workflow run ID */
  workflowRunId: number;
  /** Workflow file path (e.g., .github/workflows/deploy.yml) */
  workflowPath: string;
  /** ISO 8601 timestamp of deployment start */
  timestamp: string;
  /** GitHub username of who triggered the deployment */
  triggeredBy: string;
  /** Current deployment status */
  status: DeploymentStatus;
  /** Target infrastructure type */
  target: DeploymentTarget;
  /** Whether this deployment included a database migration */
  includesMigration: boolean;
  /** Duration of deployment in milliseconds (if completed) */
  durationMs?: number;
  /** Error message if deployment failed */
  errorMessage?: string;
}

/** Parameters for recording a new deployment */
export interface RecordDeploymentParams {
  ref: string;
  environment: string;
  workflowRunId: number;
  workflowPath: string;
  triggeredBy: string;
  target: DeploymentTarget;
  includesMigration?: boolean;
}

/** Parameters for updating deployment status */
export interface UpdateDeploymentParams {
  id: string;
  status: DeploymentStatus;
  durationMs?: number;
  errorMessage?: string;
}

/** Query parameters for listing deployments */
export interface ListDeploymentsParams {
  environment?: string;
  target?: DeploymentTarget;
  status?: DeploymentStatus;
  limit?: number;
  offset?: number;
}

/** Environment summary for the dashboard */
export interface EnvironmentSummary {
  /** Environment name */
  name: string;
  /** Currently deployed version/ref */
  currentRef: string;
  /** Timestamp of current deployment */
  deployedAt: string;
  /** Current health status */
  health: HealthStatus;
  /** ID of current deployment */
  currentDeploymentId: string;
  /** Recent deployment history */
  recentDeployments: Deployment[];
}
