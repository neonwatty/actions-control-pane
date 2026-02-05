import { describe, it, expect, beforeEach } from "vitest";

import { DeploymentRegistry, MemoryDeploymentStorage } from "../../src/registry/index.js";
import type { RecordDeploymentParams } from "../../src/types/index.js";

describe("DeploymentRegistry", () => {
  let storage: MemoryDeploymentStorage;
  let registry: DeploymentRegistry;

  beforeEach(() => {
    storage = new MemoryDeploymentStorage();
    registry = new DeploymentRegistry(storage);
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

  describe("recordDeployment", () => {
    it("should create a deployment with generated ID", async () => {
      const params = createDeploymentParams();
      const deployment = await registry.recordDeployment(params);

      expect(deployment.id).toMatch(/^dep_/);
      expect(deployment.ref).toBe(params.ref);
      expect(deployment.environment).toBe(params.environment);
      expect(deployment.status).toBe("pending");
    });

    it("should set timestamp to current time", async () => {
      const before = new Date().toISOString();
      const deployment = await registry.recordDeployment(createDeploymentParams());
      const after = new Date().toISOString();

      expect(deployment.timestamp >= before).toBe(true);
      expect(deployment.timestamp <= after).toBe(true);
    });

    it("should default includesMigration to false", async () => {
      const deployment = await registry.recordDeployment(createDeploymentParams());
      expect(deployment.includesMigration).toBe(false);
    });

    it("should set includesMigration when provided", async () => {
      const deployment = await registry.recordDeployment(
        createDeploymentParams({ includesMigration: true })
      );
      expect(deployment.includesMigration).toBe(true);
    });

    it("should reject empty ref", async () => {
      await expect(
        registry.recordDeployment(createDeploymentParams({ ref: "" }))
      ).rejects.toThrow("Deployment ref cannot be empty");
    });

    it("should reject empty environment", async () => {
      await expect(
        registry.recordDeployment(createDeploymentParams({ environment: "  " }))
      ).rejects.toThrow("Environment cannot be empty");
    });

    it("should reject invalid workflow run ID", async () => {
      await expect(
        registry.recordDeployment(createDeploymentParams({ workflowRunId: 0 }))
      ).rejects.toThrow("Workflow run ID must be positive");
    });
  });

  describe("updateDeployment", () => {
    it("should update deployment status", async () => {
      const deployment = await registry.recordDeployment(createDeploymentParams());
      const updated = await registry.updateDeployment({
        id: deployment.id,
        status: "success",
      });

      expect(updated.status).toBe("success");
    });

    it("should update duration when provided", async () => {
      const deployment = await registry.recordDeployment(createDeploymentParams());
      const updated = await registry.updateDeployment({
        id: deployment.id,
        status: "success",
        durationMs: 5000,
      });

      expect(updated.durationMs).toBe(5000);
    });

    it("should update error message when provided", async () => {
      const deployment = await registry.recordDeployment(createDeploymentParams());
      const updated = await registry.updateDeployment({
        id: deployment.id,
        status: "failure",
        errorMessage: "Pod failed to start",
      });

      expect(updated.errorMessage).toBe("Pod failed to start");
    });

    it("should throw for non-existent deployment", async () => {
      await expect(
        registry.updateDeployment({ id: "nonexistent", status: "success" })
      ).rejects.toThrow("Deployment not found: nonexistent");
    });
  });

  describe("getDeployment", () => {
    it("should return deployment by ID", async () => {
      const created = await registry.recordDeployment(createDeploymentParams());
      const retrieved = await registry.getDeployment(created.id);

      expect(retrieved).toEqual(created);
    });

    it("should return null for non-existent ID", async () => {
      const result = await registry.getDeployment("nonexistent");
      expect(result).toBeNull();
    });
  });

  describe("getCurrentDeployment", () => {
    it("should return most recent successful deployment", async () => {
      await registry.recordDeployment(
        createDeploymentParams({ ref: "v1.0.0" })
      );
      const success = await registry.recordDeployment(
        createDeploymentParams({ ref: "v1.1.0" })
      );
      await registry.updateDeployment({ id: success.id, status: "success" });

      const current = await registry.getCurrentDeployment("production");
      expect(current?.ref).toBe("v1.1.0");
    });

    it("should return null when no successful deployments exist", async () => {
      await registry.recordDeployment(createDeploymentParams());
      const current = await registry.getCurrentDeployment("production");
      expect(current).toBeNull();
    });
  });

  describe("listDeployments", () => {
    it("should filter by environment", async () => {
      await registry.recordDeployment(
        createDeploymentParams({ environment: "staging" })
      );
      await registry.recordDeployment(
        createDeploymentParams({ environment: "production" })
      );

      const results = await registry.listDeployments({ environment: "staging" });
      expect(results).toHaveLength(1);
      expect(results[0]?.environment).toBe("staging");
    });

    it("should filter by target", async () => {
      await registry.recordDeployment(
        createDeploymentParams({ target: "lambda" })
      );
      await registry.recordDeployment(
        createDeploymentParams({ target: "kubernetes" })
      );

      const results = await registry.listDeployments({ target: "lambda" });
      expect(results).toHaveLength(1);
      expect(results[0]?.target).toBe("lambda");
    });

    it("should respect limit and offset", async () => {
      for (let i = 0; i < 5; i++) {
        await registry.recordDeployment(
          createDeploymentParams({ ref: `v1.${i}.0` })
        );
      }

      const results = await registry.listDeployments({ limit: 2, offset: 1 });
      expect(results).toHaveLength(2);
    });
  });

  describe("markAsRolledBack", () => {
    it("should update deployment status to rolled_back", async () => {
      const deployment = await registry.recordDeployment(createDeploymentParams());
      await registry.updateDeployment({ id: deployment.id, status: "success" });
      await registry.markAsRolledBack(deployment.id);

      const updated = await registry.getDeployment(deployment.id);
      expect(updated?.status).toBe("rolled_back");
    });

    it("should throw for non-existent deployment", async () => {
      await expect(registry.markAsRolledBack("nonexistent")).rejects.toThrow(
        "Deployment not found: nonexistent"
      );
    });
  });
});
