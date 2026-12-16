import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { runDeployEnable } from "../src/deploy.js";
import { runDoctor } from "../src/doctor.js";
import { runFrameworkCli } from "../src/framework-cli.js";
import { renderDeployCaller } from "../src/setup.js";

function writeApp(config: unknown, extra?: { workflow?: string; workflowName?: string }): string {
  const cwd = mkdtempSync(path.join(tmpdir(), "framework-deploy-"));
  writeFileSync(path.join(cwd, "framework.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(
    path.join(cwd, "package.json"),
    `${JSON.stringify({ name: "sample-app", private: true, dependencies: { next: "16.0.0" } }, null, 2)}\n`,
  );
  if (extra?.workflow !== undefined) {
    mkdirSync(path.join(cwd, ".github", "workflows"), { recursive: true });
    writeFileSync(path.join(cwd, ".github", "workflows", extra.workflowName ?? "deploy.yml"), extra.workflow);
  }
  return cwd;
}

describe("framework deploy enable", () => {
  it("writes a caller that holds no deploy settings", () => {
    const cwd = writeApp({ workflowRef: "main" });
    try {
      const dryRun = runDeployEnable({ cwd, dryRun: true });
      expect(dryRun.exitCode).toBe(0);
      expect(dryRun.wrote).toBe(false);
      expect(dryRun.lines[0]).toBe("framework deploy enable (dry-run)");
      expect(dryRun.lines.some((line) => line.includes("write  .github/workflows/deploy.yml"))).toBe(true);

      const enabled = runDeployEnable({ cwd });
      expect(enabled.exitCode).toBe(0);
      expect(enabled.wrote).toBe(true);
      const caller = readFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), "utf8");
      expect(caller.startsWith("# managed-by: @app-framework/dev-tools deploy\n")).toBe(true);
      expect(caller).toContain("uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@main");
      expect(caller).not.toContain("with:");
      expect(caller).not.toContain("rsync");
      expect(caller).not.toContain("/all-apps/");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("reports a legacy workflow and archives it only with --approve-switch", () => {
    const owned = "name: Local deploy\n";
    const cwd = writeApp({ workflowRef: "main" }, { workflow: owned });
    try {
      const blocked = runDeployEnable({ cwd, dryRun: true });
      expect(blocked.exitCode).toBe(1);
      expect(blocked.wrote).toBe(false);
      expect(blocked.lines.join("\n")).toContain("an application-owned or legacy deploy workflow is still active");
      expect(readFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), "utf8")).toBe(owned);

      const switched = runDeployEnable({ cwd, approveSwitch: true });
      expect(switched.exitCode).toBe(0);
      expect(switched.wrote).toBe(true);
      expect(readFileSync(path.join(cwd, ".github", "workflow-archive", "deploy.yml"), "utf8")).toBe(owned);
      expect(readFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), "utf8")).toContain(
        "uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@main",
      );
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("rejects the retired profile and deploy settings", () => {
    const cwd = writeApp({ profile: "static-web", workflowRef: "main", deploy: { outputDirectory: "out" } });
    try {
      const result = runDeployEnable({ cwd, dryRun: true });
      expect(result.exitCode).toBe(1);
      expect(result.lines.join("\n")).toContain("profile is no longer used");
      expect(result.lines.join("\n")).toContain("deploy settings are no longer used");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("renders a pinned caller without inputs", () => {
    const rendered = renderDeployCaller({ repository: "Clain-Apps/App-Framework", workflowRef: "deploy-v1" });
    const parsed = parse(rendered) as { jobs: { deploy: { uses: string; with?: unknown } } };
    expect(parsed.jobs.deploy.uses).toBe("Clain-Apps/App-Framework/.github/workflows/deploy.yml@deploy-v1");
    expect(parsed.jobs.deploy.with).toBeUndefined();
  });
});

describe("framework doctor deploy", () => {
  it("does not treat a missing caller as integrated", async () => {
    const cwd = writeApp({ workflowRef: "main" });
    try {
      const result = await runDoctor({ cwd });
      expect(result.exitCode).toBe(1);
      expect(result.summary).toBe("configuration-drift");
      expect(result.lines.join("\n")).toContain("Run framework deploy enable");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("exposes deploy enable through the framework CLI", async () => {
    const logs: string[] = [];
    const code = await runFrameworkCli(["deploy"], (line) => logs.push(line));
    expect(code).toBe(1);
    expect(logs.join("\n")).toContain("framework deploy enable");
  });
});
