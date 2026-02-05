/**
 * Type exports for the GitHub Actions Deployment Control Plane.
 */

export type {
  Deployment,
  DeploymentStatus,
  DeploymentTarget,
  EnvironmentSummary,
  HealthStatus,
  ListDeploymentsParams,
  RecordDeploymentParams,
  UpdateDeploymentParams,
} from "./deployment.js";

export type {
  ComponentRollbackResult,
  DeploymentGroup,
  GroupRollbackResult,
  RollbackOperation,
  RollbackParams,
  RollbackSafetyCheck,
  RollbackStatus,
  WorkflowDispatchParams,
} from "./rollback.js";
