/**
 * In-memory storage implementation for development and testing.
 */

import type {
  Deployment,
  ListDeploymentsParams,
} from "../types/index.js";

import type { DeploymentStorage } from "./deployment-registry.js";

/**
 * In-memory implementation of DeploymentStorage.
 * Useful for development, testing, and lightweight deployments.
 */
export class MemoryDeploymentStorage implements DeploymentStorage {
  private deployments = new Map<string, Deployment>();

  save(deployment: Deployment): Promise<void> {
    this.deployments.set(deployment.id, { ...deployment });
    return Promise.resolve();
  }

  findById(id: string): Promise<Deployment | null> {
    const deployment = this.deployments.get(id);
    return Promise.resolve(deployment ? { ...deployment } : null);
  }

  findByEnvironment(
    environment: string,
    limit: number
  ): Promise<Deployment[]> {
    const matching = Array.from(this.deployments.values())
      .filter((d) => d.environment === environment)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return Promise.resolve(matching.slice(0, limit).map((d) => ({ ...d })));
  }

  list(params: ListDeploymentsParams): Promise<Deployment[]> {
    let results = Array.from(this.deployments.values());

    if (params.environment) {
      results = results.filter((d) => d.environment === params.environment);
    }

    if (params.target) {
      results = results.filter((d) => d.target === params.target);
    }

    if (params.status) {
      results = results.filter((d) => d.status === params.status);
    }

    results.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    const offset = params.offset ?? 0;
    const limit = params.limit ?? 50;

    return Promise.resolve(
      results.slice(offset, offset + limit).map((d) => ({ ...d }))
    );
  }

  update(id: string, updates: Partial<Deployment>): Promise<void> {
    const existing = this.deployments.get(id);
    if (!existing) {
      return Promise.reject(new Error(`Deployment not found: ${id}`));
    }

    this.deployments.set(id, { ...existing, ...updates });
    return Promise.resolve();
  }

  /**
   * Clears all deployments. Useful for testing.
   */
  clear(): void {
    this.deployments.clear();
  }

  /**
   * Gets the count of stored deployments. Useful for testing.
   */
  count(): number {
    return this.deployments.size;
  }
}
