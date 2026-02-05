/**
 * Rollback Service - Manages deployment rollbacks.
 *
 * Provides one-click rollback functionality by:
 * 1. Checking rollback safety (migration awareness)
 * 2. Triggering the correct workflow_dispatch with the right tag/ref
 * 3. Recording the rollback operation
 */

import type { Octokit } from "@octokit/rest";

import type { DeploymentRegistry } from "../registry/deployment-registry.js";
import type {
  RollbackOperation,
  RollbackParams,
  RollbackSafetyCheck,
  WorkflowDispatchParams,
} from "../types/index.js";

/** Generates a unique rollback operation ID */
function generateRollbackId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `rb_${timestamp}_${random}`;
}

/** Rollback service configuration */
export interface RollbackServiceConfig {
  /** GitHub repository owner */
  owner: string;
  /** GitHub repository name */
  repo: string;
  /** Default branch for workflow dispatch */
  defaultBranch: string;
}

/** Rollback service for managing deployment rollbacks */
export class RollbackService {
  constructor(
    private readonly registry: DeploymentRegistry,
    private readonly octokit: Octokit,
    private readonly config: RollbackServiceConfig
  ) {}

  /**
   * Checks if a rollback is safe to perform.
   * Warns about migrations and other potential issues.
   */
  async checkRollbackSafety(
    targetDeploymentId: string,
    environment: string
  ): Promise<RollbackSafetyCheck> {
    const warnings: string[] = [];
    const errors: string[] = [];

    const targetDeployment = await this.registry.getDeployment(
      targetDeploymentId
    );
    if (!targetDeployment) {
      return {
        safe: false,
        warnings: [],
        errors: [`Target deployment not found: ${targetDeploymentId}`],
        hasMigration: false,
      };
    }

    if (targetDeployment.environment !== environment) {
      errors.push(
        `Target deployment is for ${targetDeployment.environment}, not ${environment}`
      );
    }

    if (targetDeployment.status !== "success") {
      errors.push(
        `Target deployment status is ${targetDeployment.status}, not success`
      );
    }

    const currentDeployment =
      await this.registry.getCurrentDeployment(environment);

    if (currentDeployment?.includesMigration) {
      warnings.push(
        "Current deployment includes a database migration. " +
          "Rolling back may cause application/database schema mismatch."
      );
    }

    const deploymentsBetween = await this.getDeploymentsBetween(
      targetDeploymentId,
      currentDeployment?.id ?? "",
      environment
    );

    const migrationsInPath = deploymentsBetween.filter(
      (d) => d.includesMigration
    );
    if (migrationsInPath.length > 0) {
      warnings.push(
        `${String(migrationsInPath.length)} deployment(s) with migrations will be skipped. ` +
          "Verify database compatibility before proceeding."
      );
    }

    return {
      safe: errors.length === 0,
      warnings,
      errors,
      hasMigration: migrationsInPath.length > 0,
    };
  }

  /**
   * Initiates a rollback to a previous deployment.
   */
  async initiateRollback(params: RollbackParams): Promise<RollbackOperation> {
    if (!params.skipSafetyChecks) {
      const safetyCheck = await this.checkRollbackSafety(
        params.targetDeploymentId,
        params.environment
      );

      if (!safetyCheck.safe) {
        throw new Error(
          `Rollback blocked: ${safetyCheck.errors.join("; ")}`
        );
      }
    }

    const targetDeployment = await this.registry.getDeployment(
      params.targetDeploymentId
    );
    if (!targetDeployment) {
      throw new Error(
        `Target deployment not found: ${params.targetDeploymentId}`
      );
    }

    const currentDeployment = await this.registry.getCurrentDeployment(
      params.environment
    );

    const rollbackOp: RollbackOperation = {
      id: generateRollbackId(),
      fromDeploymentId: currentDeployment?.id ?? "",
      toDeploymentId: params.targetDeploymentId,
      environment: params.environment,
      initiatedBy: params.initiatedBy,
      status: "in_progress",
      timestamp: new Date().toISOString(),
      ...(params.reason !== undefined && { reason: params.reason }),
    };

    await this.triggerWorkflowDispatch({
      owner: this.config.owner,
      repo: this.config.repo,
      workflowPath: targetDeployment.workflowPath,
      ref: targetDeployment.ref,
      inputs: {
        environment: params.environment,
        rollback_from: currentDeployment?.ref ?? "",
      },
    });

    if (currentDeployment) {
      await this.registry.markAsRolledBack(currentDeployment.id);
    }

    return rollbackOp;
  }

  /**
   * Triggers a GitHub Actions workflow dispatch.
   */
  private async triggerWorkflowDispatch(
    params: WorkflowDispatchParams
  ): Promise<void> {
    await this.octokit.actions.createWorkflowDispatch({
      owner: params.owner,
      repo: params.repo,
      workflow_id: params.workflowPath,
      ref: params.ref,
      ...(params.inputs !== undefined && { inputs: params.inputs }),
    });
  }

  /**
   * Gets deployments between two deployment IDs for an environment.
   */
  private async getDeploymentsBetween(
    fromId: string,
    toId: string,
    environment: string
  ): Promise<{ includesMigration: boolean }[]> {
    const history = await this.registry.getDeploymentHistory(environment, 100);

    const fromIndex = history.findIndex((d) => d.id === fromId);
    const toIndex = history.findIndex((d) => d.id === toId);

    if (fromIndex === -1 || toIndex === -1) {
      return [];
    }

    const start = Math.min(fromIndex, toIndex);
    const end = Math.max(fromIndex, toIndex);

    return history.slice(start, end + 1).map((d) => ({
      includesMigration: d.includesMigration,
    }));
  }
}
