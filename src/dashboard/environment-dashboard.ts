/**
 * Environment Dashboard - Single view of deployment state.
 *
 * Provides visibility into:
 * - Current version deployed per environment
 * - Deploy time and who deployed
 * - Health status (when integrated with observability)
 * - Recent deployment history
 */

import type { DeploymentRegistry } from "../registry/deployment-registry.js";
import type {
  Deployment,
  EnvironmentSummary,
  HealthStatus,
} from "../types/index.js";

/** Health check function type */
export type HealthChecker = (
  environment: string,
  deployment: Deployment
) => Promise<HealthStatus>;

/** Default health checker that always returns unknown */
const defaultHealthChecker: HealthChecker = (): Promise<HealthStatus> => {
  return Promise.resolve("unknown");
};

/** Dashboard configuration */
export interface DashboardConfig {
  /** Environments to track */
  environments: string[];
  /** Number of recent deployments to show per environment */
  historyLimit: number;
  /** Optional health checker function */
  healthChecker?: HealthChecker;
}

/** Environment dashboard for deployment visibility */
export class EnvironmentDashboard {
  private readonly healthChecker: HealthChecker;

  constructor(
    private readonly registry: DeploymentRegistry,
    private readonly config: DashboardConfig
  ) {
    this.healthChecker = config.healthChecker ?? defaultHealthChecker;
  }

  /**
   * Gets a summary for a specific environment.
   */
  async getEnvironmentSummary(
    environment: string
  ): Promise<EnvironmentSummary | null> {
    const currentDeployment =
      await this.registry.getCurrentDeployment(environment);

    if (!currentDeployment) {
      return null;
    }

    const recentDeployments = await this.registry.getDeploymentHistory(
      environment,
      this.config.historyLimit
    );

    const health = await this.healthChecker(environment, currentDeployment);

    return {
      name: environment,
      currentRef: currentDeployment.ref,
      deployedAt: currentDeployment.timestamp,
      health,
      currentDeploymentId: currentDeployment.id,
      recentDeployments,
    };
  }

  /**
   * Gets summaries for all configured environments.
   */
  async getAllEnvironmentSummaries(): Promise<EnvironmentSummary[]> {
    const summaries: EnvironmentSummary[] = [];

    for (const environment of this.config.environments) {
      const summary = await this.getEnvironmentSummary(environment);
      if (summary) {
        summaries.push(summary);
      }
    }

    return summaries;
  }

  /**
   * Gets recent deployments across all environments.
   */
  async getRecentDeployments(limit = 20): Promise<Deployment[]> {
    return this.registry.listDeployments({ limit });
  }

  /**
   * Gets deployments for a specific environment filtered by status.
   */
  async getDeploymentsByStatus(
    environment: string,
    status: "success" | "failure" | "rolled_back"
  ): Promise<Deployment[]> {
    return this.registry.listDeployments({
      environment,
      status,
      limit: this.config.historyLimit,
    });
  }

  /**
   * Compares two deployments and returns metadata about what changed.
   */
  async compareDeployments(
    fromId: string,
    toId: string
  ): Promise<DeploymentComparison | null> {
    const from = await this.registry.getDeployment(fromId);
    const to = await this.registry.getDeployment(toId);

    if (!from || !to) {
      return null;
    }

    return {
      from: {
        id: from.id,
        ref: from.ref,
        timestamp: from.timestamp,
        triggeredBy: from.triggeredBy,
      },
      to: {
        id: to.id,
        ref: to.ref,
        timestamp: to.timestamp,
        triggeredBy: to.triggeredBy,
      },
      includesMigrations: from.includesMigration || to.includesMigration,
      targetChanged: from.target !== to.target,
    };
  }
}

/** Comparison metadata between two deployments */
export interface DeploymentComparison {
  from: DeploymentRef;
  to: DeploymentRef;
  includesMigrations: boolean;
  targetChanged: boolean;
}

/** Minimal deployment reference for comparisons */
interface DeploymentRef {
  id: string;
  ref: string;
  timestamp: string;
  triggeredBy: string;
}
