import { describe, it, expect, beforeEach } from "vitest";

import {
  EnvironmentDashboard,
  type DashboardConfig,
} from "../../src/dashboard/index.js";
import {
  DeploymentRegistry,
  MemoryDeploymentStorage,
} from "../../src/registry/index.js";
import type { HealthStatus, RecordDeploymentParams } from "../../src/types/index.js";

describe("EnvironmentDashboard", () => {
  let storage: MemoryDeploymentStorage;
  let registry: DeploymentRegistry;
  let dashboard: EnvironmentDashboard;
  let config: DashboardConfig;

  beforeEach(() => {
    storage = new MemoryDeploymentStorage();
    registry = new DeploymentRegistry(storage);
    config = {
      environments: ["staging", "production"],
      historyLimit: 10,
    };
    dashboard = new EnvironmentDashboard(registry, config);
  });

  const createDeploymentParams = (
    overrides: Partial<RecordDeploymentParams> = {}
  ): RecordDeploymentParams => ({
    ref: "v1.0.0",
    environment: "production",
    workflowRunId: 12345,
    workflowPath: ".github/workflows/deploy.yml",
    triggeredBy: "testuser",
    target: "kubernetes",
    ...overrides,
  });

  const createSuccessfulDeployment = async (
    overrides: Partial<RecordDeploymentParams> = {}
  ) => {
    const deployment = await registry.recordDeployment(
      createDeploymentParams(overrides)
    );
    await registry.updateDeployment({ id: deployment.id, status: "success" });
    return registry.getDeployment(deployment.id);
  };

  describe("getEnvironmentSummary", () => {
    it("should return null when no deployments exist", async () => {
      const summary = await dashboard.getEnvironmentSummary("production");
      expect(summary).toBeNull();
    });

    it("should return summary with current deployment info", async () => {
      await createSuccessfulDeployment({ ref: "v1.2.3" });

      const summary = await dashboard.getEnvironmentSummary("production");

      expect(summary).not.toBeNull();
      expect(summary?.name).toBe("production");
      expect(summary?.currentRef).toBe("v1.2.3");
      expect(summary?.health).toBe("unknown");
    });

    it("should include recent deployments", async () => {
      await createSuccessfulDeployment({ ref: "v1.0.0" });
      await createSuccessfulDeployment({ ref: "v1.1.0" });
      await createSuccessfulDeployment({ ref: "v1.2.0" });

      const summary = await dashboard.getEnvironmentSummary("production");

      expect(summary?.recentDeployments.length).toBeGreaterThanOrEqual(3);
    });

    it("should use custom health checker when provided", async () => {
      const customConfig: DashboardConfig = {
        ...config,
        healthChecker: async (): Promise<HealthStatus> => "healthy",
      };
      const customDashboard = new EnvironmentDashboard(registry, customConfig);

      await createSuccessfulDeployment();

      const summary = await customDashboard.getEnvironmentSummary("production");
      expect(summary?.health).toBe("healthy");
    });
  });

  describe("getAllEnvironmentSummaries", () => {
    it("should return summaries for all configured environments with deployments", async () => {
      await createSuccessfulDeployment({ environment: "staging" });
      await createSuccessfulDeployment({ environment: "production" });

      const summaries = await dashboard.getAllEnvironmentSummaries();

      expect(summaries).toHaveLength(2);
      expect(summaries.map((s) => s.name).sort()).toEqual([
        "production",
        "staging",
      ]);
    });

    it("should skip environments with no deployments", async () => {
      await createSuccessfulDeployment({ environment: "production" });

      const summaries = await dashboard.getAllEnvironmentSummaries();

      expect(summaries).toHaveLength(1);
      expect(summaries[0]?.name).toBe("production");
    });
  });

  describe("getRecentDeployments", () => {
    it("should return deployments across all environments", async () => {
      await createSuccessfulDeployment({ environment: "staging" });
      await createSuccessfulDeployment({ environment: "production" });

      const recent = await dashboard.getRecentDeployments();

      expect(recent).toHaveLength(2);
    });

    it("should respect limit parameter", async () => {
      for (let i = 0; i < 5; i++) {
        await createSuccessfulDeployment({ ref: `v1.${i}.0` });
      }

      const recent = await dashboard.getRecentDeployments(3);

      expect(recent).toHaveLength(3);
    });
  });

  describe("getDeploymentsByStatus", () => {
    it("should filter deployments by status", async () => {
      const successful = await registry.recordDeployment(
        createDeploymentParams({ ref: "v1.0.0" })
      );
      await registry.updateDeployment({ id: successful.id, status: "success" });

      const failed = await registry.recordDeployment(
        createDeploymentParams({ ref: "v1.1.0" })
      );
      await registry.updateDeployment({ id: failed.id, status: "failure" });

      const successResults = await dashboard.getDeploymentsByStatus(
        "production",
        "success"
      );
      const failureResults = await dashboard.getDeploymentsByStatus(
        "production",
        "failure"
      );

      expect(successResults).toHaveLength(1);
      expect(failureResults).toHaveLength(1);
      expect(successResults[0]?.ref).toBe("v1.0.0");
      expect(failureResults[0]?.ref).toBe("v1.1.0");
    });
  });

  describe("compareDeployments", () => {
    it("should return null when deployment not found", async () => {
      const comparison = await dashboard.compareDeployments(
        "nonexistent1",
        "nonexistent2"
      );
      expect(comparison).toBeNull();
    });

    it("should compare two deployments", async () => {
      const from = await createSuccessfulDeployment({
        ref: "v1.0.0",
        triggeredBy: "user1",
      });
      const to = await createSuccessfulDeployment({
        ref: "v1.1.0",
        triggeredBy: "user2",
      });

      const comparison = await dashboard.compareDeployments(from!.id, to!.id);

      expect(comparison).not.toBeNull();
      expect(comparison?.from.ref).toBe("v1.0.0");
      expect(comparison?.to.ref).toBe("v1.1.0");
      expect(comparison?.from.triggeredBy).toBe("user1");
      expect(comparison?.to.triggeredBy).toBe("user2");
    });

    it("should indicate when migrations are included", async () => {
      const from = await createSuccessfulDeployment({
        ref: "v1.0.0",
        includesMigration: true,
      });
      const to = await createSuccessfulDeployment({ ref: "v1.1.0" });

      const comparison = await dashboard.compareDeployments(from!.id, to!.id);

      expect(comparison?.includesMigrations).toBe(true);
    });

    it("should indicate when target changed", async () => {
      const from = await createSuccessfulDeployment({
        ref: "v1.0.0",
        target: "kubernetes",
      });
      const to = await createSuccessfulDeployment({
        ref: "v1.1.0",
        target: "lambda",
      });

      const comparison = await dashboard.compareDeployments(from!.id, to!.id);

      expect(comparison?.targetChanged).toBe(true);
    });
  });
});
