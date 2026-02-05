/**
 * GitHub Actions Deployment Control Plane
 *
 * A lightweight layer on top of GitHub Actions that tracks deployment state
 * across heterogeneous targets (K8s, Lambda, DB) and provides rollback controls.
 *
 * @packageDocumentation
 */

// Types
export type {
  ComponentRollbackResult,
  Deployment,
  DeploymentGroup,
  DeploymentStatus,
  DeploymentTarget,
  EnvironmentSummary,
  GroupRollbackResult,
  HealthStatus,
  ListDeploymentsParams,
  RecordDeploymentParams,
  RollbackOperation,
  RollbackParams,
  RollbackSafetyCheck,
  RollbackStatus,
  UpdateDeploymentParams,
  WorkflowDispatchParams,
} from "./types/index.js";

// Registry
export {
  DeploymentRegistry,
  MemoryDeploymentStorage,
} from "./registry/index.js";
export type { DeploymentStorage } from "./registry/index.js";

// Rollback
export { RollbackService } from "./rollback/index.js";
export type { RollbackServiceConfig } from "./rollback/index.js";

// Dashboard
export { EnvironmentDashboard } from "./dashboard/index.js";
export type {
  DashboardConfig,
  DeploymentComparison,
  HealthChecker,
} from "./dashboard/index.js";
