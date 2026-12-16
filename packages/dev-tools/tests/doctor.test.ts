import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runAdopt } from "../src/adopt.js";
import { runDoctor } from "../src/doctor.js";
import { runSetup } from "../src/setup.js";

function writeApp(): string {
  const cwd = mkdtempSync(path.join(tmpdir(), "framework-doctor-"));
  writeFileSync(
    path.join(cwd, "package.json"),
    `${JSON.stringify({ name: "sample-app", private: true, packageManager: "pnpm@12.15.0" }, null, 2)}\n`,
  );
  return cwd;
}

describe("framework doctor", () => {
  it("reports a directory that has not been adopted", async () => {
    const cwd = writeApp();
    try {
      const result = await runDoctor({ cwd, fetch: async () => new Response("missing", { status: 404 }) });
      expect(result.exitCode).toBe(1);
      expect(result.summary).toBe("not-integrated");
      expect(result.lines.join("\n")).toContain("framework.config.json is missing");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("reports selected GitHub Release packages that are not installed", async () => {
    const cwd = writeApp();
    try {
      expect(runAdopt({ cwd, runCommand: () => ({ status: 0, stdout: "", stderr: "" }) }).exitCode).toBe(0);
      const result = await runDoctor({ cwd, fetch: async () => new Response("missing", { status: 404 }) });
      expect(result.exitCode).toBe(1);
      expect(result.summary).toBe("configuration-drift");
      expect(result.lines.join("\n")).toContain("selected and available but not installed");
      expect(result.lines.join("\n")).toContain("cursor-standards 1.0.0");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("reports a legacy deploy caller as a conflict when deploy is selected", async () => {
    const cwd = writeApp();
    try {
      writeFileSync(
        path.join(cwd, "framework.config.json"),
        `${JSON.stringify({ workflowRef: "main" }, null, 2)}\n`,
      );
      mkdirSync(path.join(cwd, ".github", "workflows"), { recursive: true });
      writeFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), "name: Local\n");
      const result = await runDoctor({ cwd, fetch: async () => new Response("missing", { status: 404 }) });
      expect(result.exitCode).toBe(1);
      expect(result.summary).toBe("conflict");
      expect(result.lines.join("\n")).toContain("application-owned");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("reports configuration drift when selected standards are missing", async () => {
    const cwd = writeApp();
    try {
      writeFileSync(
        path.join(cwd, "framework.config.json"),
        `${JSON.stringify({ capabilities: { "app-config": true, "cursor-standards": true, ui: false, "dev-tools": false } }, null, 2)}\n`,
      );
      const result = await runDoctor({ cwd, fetch: async () => new Response("missing", { status: 404 }) });
      expect(result.exitCode).toBe(1);
      expect(result.summary).toBe("configuration-drift");
      expect(runSetup({ cwd }).wrote).toBe(true);
      const current = await runDoctor({ cwd, fetch: async () => new Response("missing", { status: 404 }) });
      expect(current.summary).toBe("configuration-drift");
      expect(current.lines.join("\n")).toContain("integrated  cursor-standards 1.0.0");
      expect(current.lines.join("\n")).toContain("@app-framework/app-config is selected and available but not installed");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
