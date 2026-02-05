/**
 * Deployment Registry - Records and queries deployment history.
 *
 * Provides the single source of truth for "what's running in prod right now"
 * by tracking every deployment: tag/commit, environment, workflow run,
 * timestamp, who triggered it, and success/failure status.
 */

import type {
  Deployment,
  DeploymentStatus,
  ListDeploymentsParams,
  RecordDeploymentParams,
  UpdateDeploymentParams,
} from "../types/index.js";

/** Storage interface for deployment records */
export interface DeploymentStorage {
  save(deployment: Deployment): Promise<void>;
  findById(id: string): Promise<Deployment | null>;
  findByEnvironment(environment: string, limit: number): Promise<Deployment[]>;
  list(params: ListDeploymentsParams): Promise<Deployment[]>;
  update(id: string, updates: Partial<Deployment>): Promise<void>;
}

/** Generates a unique deployment ID */
function generateDeploymentId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `dep_${timestamp}_${random}`;
}

/** Validates deployment parameters */
function validateRecordParams(params: RecordDeploymentParams): void {
  if (!params.ref.trim()) {
    throw new Error("Deployment ref cannot be empty");
  }
  if (!params.environment.trim()) {
    throw new Error("Environment cannot be empty");
  }
  if (params.workflowRunId <= 0) {
    throw new Error("Workflow run ID must be positive");
  }
  if (!params.workflowPath.trim()) {
    throw new Error("Workflow path cannot be empty");
  }
  if (!params.triggeredBy.trim()) {
    throw new Error("Triggered by cannot be empty");
  }
}

/** Deployment registry for recording and querying deployment history */
export class DeploymentRegistry {
  constructor(private readonly storage: DeploymentStorage) {}

  /**
   * Records a new deployment in the registry.
   * Called when a deployment workflow is triggered.
   */
  async recordDeployment(params: RecordDeploymentParams): Promise<Deployment> {
    validateRecordParams(params);

    const deployment: Deployment = {
      id: generateDeploymentId(),
      ref: params.ref,
      environment: params.environment,
      workflowRunId: params.workflowRunId,
      workflowPath: params.workflowPath,
      timestamp: new Date().toISOString(),
      triggeredBy: params.triggeredBy,
      status: "pending",
      target: params.target,
      includesMigration: params.includesMigration ?? false,
    };

    await this.storage.save(deployment);
    return deployment;
  }

  /**
   * Updates the status of an existing deployment.
   * Called when a deployment completes or fails.
   */
  async updateDeployment(params: UpdateDeploymentParams): Promise<Deployment> {
    const deployment = await this.storage.findById(params.id);
    if (!deployment) {
      throw new Error(`Deployment not found: ${params.id}`);
    }

    const updates: Partial<Deployment> = {
      status: params.status,
    };

    if (params.durationMs !== undefined) {
      updates.durationMs = params.durationMs;
    }

    if (params.errorMessage !== undefined) {
      updates.errorMessage = params.errorMessage;
    }

    await this.storage.update(params.id, updates);

    return { ...deployment, ...updates };
  }

  /**
   * Gets a deployment by its ID.
   */
  async getDeployment(id: string): Promise<Deployment | null> {
    return this.storage.findById(id);
  }

  /**
   * Gets the current (most recent successful) deployment for an environment.
   */
  async getCurrentDeployment(environment: string): Promise<Deployment | null> {
    const deployments = await this.storage.findByEnvironment(environment, 10);
    return (
      deployments.find((d) => d.status === "success") ?? null
    );
  }

  /**
   * Lists deployments matching the given filters.
   */
  async listDeployments(params: ListDeploymentsParams): Promise<Deployment[]> {
    return this.storage.list({
      ...params,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });
  }

  /**
   * Gets deployment history for a specific environment.
   */
  async getDeploymentHistory(
    environment: string,
    limit = 20
  ): Promise<Deployment[]> {
    return this.storage.findByEnvironment(environment, limit);
  }

  /**
   * Marks a deployment as rolled back.
   */
  async markAsRolledBack(deploymentId: string): Promise<void> {
    const deployment = await this.storage.findById(deploymentId);
    if (!deployment) {
      throw new Error(`Deployment not found: ${deploymentId}`);
    }

    await this.storage.update(deploymentId, {
      status: "rolled_back" as DeploymentStatus,
    });
  }
}
