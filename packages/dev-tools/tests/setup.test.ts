import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { loadCapabilityManifest } from "../src/capabilities.js";
import { runSetupCli } from "../src/setup-cli.js";
import { packageSetupStatus, renderDeployCaller, runSetup } from "../src/setup.js";

const root = path.resolve(import.meta.dirname, "../../..");

function writeApp(config: unknown): string {
  const cwd = mkdtempSync(path.join(tmpdir(), "framework-setup-"));
  writeFileSync(path.join(cwd, "framework.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(
    path.join(cwd, "package.json"),
    `${JSON.stringify({ name: "sample-app", private: true, scripts: { dev: "echo app" }, dependencies: { react: "19.0.0" } }, null, 2)}\n`,
  );
  mkdirSync(path.join(cwd, "src"), { recursive: true });
  writeFileSync(path.join(cwd, "src", "app.ts"), "export const value = 1;\n");
  mkdirSync(path.join(cwd, ".cursor", "rules"), { recursive: true });
  writeFileSync(path.join(cwd, ".cursor", "rules", "product.mdc"), "product\n");
  writeFileSync(path.join(cwd, "README.md"), "sample\n");
  return cwd;
}

function listFiles(directory: string): string[] {
  const files: string[] = [];
  const walk = (current: string): void => {
    for (const name of readdirSync(current)) {
      const absolute = path.join(current, name);
      if (statSync(absolute).isDirectory()) walk(absolute);
      else files.push(path.relative(directory, absolute).replaceAll("\\", "/"));
    }
  };
  walk(directory);
  return files.sort();
}

describe("framework-setup", () => {
  it("lists implemented capabilities without reading an application", () => {
    const logs: string[] = [];
    expect(runSetupCli(["--list"], (line) => logs.push(line))).toBe(0);
    const report = logs.join("\n");
    expect(report).toContain("  ui  core  default-enabled  available  selectable");
    expect(report).toContain("  app-config  core  default-enabled  available  selectable");
    expect(report).toContain("  package-release  standard  opt-in  available  not-selectable");
    expect(report).not.toContain("billing");
  });

  it("sets up a deployed application without copying package source or editing its manifest", () => {
    const cwd = writeApp({ workflowRef: "main" });
    const manifestBefore = readFileSync(path.join(cwd, "package.json"), "utf8");
    const sourceBefore = readFileSync(path.join(cwd, "src", "app.ts"), "utf8");
    try {
      const dryRun = runSetup({ cwd, dryRun: true });
      expect(dryRun.exitCode).toBe(0);
      expect(dryRun.wrote).toBe(false);
      expect(dryRun.lines[0]).toBe("framework-setup (dry-run)");
      expect(listFiles(cwd)).toEqual([".cursor/rules/product.mdc", "README.md", "framework.config.json", "package.json", "src/app.ts"]);

      const applied = runSetup({ cwd });
      expect(applied.exitCode).toBe(0);
      expect(applied.wrote).toBe(false);
      expect(applied.lines).toEqual([
        "framework-setup",
        "  app-config  manual  https://github.com/Clain-Apps/App-Framework/releases/download/app-config-v0.1.0/app-framework-app-config-0.1.0.tgz is available. framework adopt installs it with the application's package manager. Setup leaves package.json unchanged.",
        "  database  off",
        "  deploy  pending  Run framework deploy enable to write .github/workflows/deploy.yml. Adoption does not deploy.",
        "  dev-tools  manual  https://github.com/Clain-Apps/App-Framework/releases/download/dev-tools-v0.2.0/app-framework-dev-tools-0.2.0.tgz is available. framework adopt installs it with the application's package manager. Setup leaves package.json unchanged.",
        "  realtime  off",
        "  ui  manual  https://github.com/Clain-Apps/App-Framework/releases/download/ui-v0.2.0/app-framework-ui-0.2.0.tgz is available. framework adopt installs it with the application's package manager. Setup leaves package.json unchanged.",
      ]);

      expect(listFiles(cwd)).toEqual([".cursor/rules/product.mdc", "README.md", "framework.config.json", "package.json", "src/app.ts"]);
      expect(readFileSync(path.join(cwd, "package.json"), "utf8")).toBe(manifestBefore);
      expect(readFileSync(path.join(cwd, "src", "app.ts"), "utf8")).toBe(sourceBefore);
      expect(readFileSync(path.join(cwd, ".cursor", "rules", "product.mdc"), "utf8")).toBe("product\n");
      expect(listFiles(cwd).some((file) => file.startsWith("packages/"))).toBe(false);

      expect(existsDirectory(path.join(cwd, ".github"))).toBe(false);

      const again = runSetup({ cwd });
      expect(again.exitCode).toBe(0);
      expect(again.wrote).toBe(false);
      expect(again.lines).toContain(
        "  deploy  pending  Run framework deploy enable to write .github/workflows/deploy.yml. Adoption does not deploy.",
      );
      expect(again.lines.some((line) => line.includes("  write  ") || line.includes("  delete  "))).toBe(false);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("leaves an application-owned deploy workflow in place", () => {
    const cwd = writeApp({ workflowRef: "main" });
    const owned = "name: Local\n";
    try {
      mkdirSync(path.join(cwd, ".github", "workflows"), { recursive: true });
      writeFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), owned);
      const result = runSetup({ cwd });
      expect(result.exitCode).toBe(1);
      expect(result.lines).toContain(
        "  deploy  conflict  .github/workflows/deploy.yml is application-owned. Run framework deploy enable --dry-run.",
      );
      expect(readFileSync(path.join(cwd, ".github", "workflows", "deploy.yml"), "utf8")).toBe(owned);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("rejects unknown, incompatible, and unsafe configuration", () => {
    const cases: Array<{ config: unknown; message: string }> = [
      { config: { profile: "static-web" }, message: "profile is no longer used." },
      { config: { workflowRef: "main", deploy: { outputDirectory: "out" } }, message: "deploy settings are no longer used." },
      {
        config: { capabilities: { "app-config": true, billing: true } },
        message: "billing is not an implemented capability.",
      },
      {
        config: { capabilities: { "app-config": true, billing: true } },
        message: "billing is not an implemented capability.",
      },
      {
        config: { capabilities: { "app-config": true, "package-release": true } },
        message: "package-release is maintained in App-Framework and cannot be selected.",
      },
      {
        config: { workflowRef: "main;rm" },
        message: 'workflowRef "main;rm" is not a supported ref.',
      },
      {
        config: { capabilities: { "app-config": true, deploy: true } },
        message: "deploy requires workflowRef.",
      },
    ];

    for (const entry of cases) {
      const cwd = writeApp(entry.config);
      try {
        const result = runSetup({ cwd });
        expect(result.exitCode, entry.message).toBe(1);
        expect(result.wrote, entry.message).toBe(false);
        expect(result.lines.join("\n"), entry.message).toContain(entry.message);
        expect(listFiles(cwd).some((file) => file.startsWith(".github/"))).toBe(false);
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    }
  });

  it("refuses the framework repository and a missing configuration file", () => {
    expect(runSetup({ cwd: root }).lines.join("\n")).toContain("Refusing to set up the framework repository.");
    const cwd = mkdtempSync(path.join(tmpdir(), "framework-setup-empty-"));
    try {
      expect(runSetup({ cwd }).lines.join("\n")).toContain("Missing framework.config.json.");
      writeFileSync(path.join(cwd, "framework.config.json"), "{");
      expect(runSetup({ cwd }).lines.join("\n")).toContain("framework.config.json is not valid JSON.");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("renders a caller without inputs and names a published package without installing it", () => {
    const rendered = renderDeployCaller({
      repository: "Clain-Apps/App-Framework",
      workflowRef: "main",
    });
    const parsed = parse(rendered) as {
      jobs: {
        deploy: {
          uses: string;
          with?: unknown;
          secrets: Record<string, string>;
        };
      };
    };
    expect(parsed.jobs.deploy.uses).toBe(
      "Clain-Apps/App-Framework/.github/workflows/deploy.yml@main",
    );
    expect(parsed.jobs.deploy.with).toBeUndefined();
    expect(parsed.jobs.deploy.secrets).toEqual({
      VPS_SSH_KEY: "${{ secrets.VPS_SSH_KEY }}",
    });
    expect(rendered).not.toContain("VPS_KNOWN_HOSTS");
    expect(rendered).not.toContain("vars.VPS_HOST");

    const { manifest } = loadCapabilityManifest();
    const ui = manifest.capabilities.find((capability) => capability.id === "ui");
    if (ui?.distribution.mechanism !== "npm") throw new Error("ui is not an npm capability");
    const manual = packageSetupStatus({ ...ui, distribution: { ...ui.distribution, status: "available" } });
    expect(manual).toEqual({
      status: "manual",
      message:
        "https://github.com/Clain-Apps/App-Framework/releases/download/ui-v0.2.0/app-framework-ui-0.2.0.tgz is available. framework adopt installs it with the application's package manager. Setup leaves package.json unchanged.",
    });
  });

  it("loads the manifest shipped inside the dev-tools package", () => {
    const packed = mkdtempSync(path.join(tmpdir(), "framework-packed-"));
    try {
      const consumer = path.join(packed, "dist", "consumer");
      mkdirSync(consumer, { recursive: true });
      cpSync(path.join(root, "capabilities", "manifest.json"), path.join(consumer, "manifest.json"));
      const modulePath = path.join(packed, "dist", "fake.js");
      writeFileSync(modulePath, "");
      const loaded = loadCapabilityManifest(pathToFileURL(modulePath).href);
      expect(loaded.assets.mode).toBe("package");
      expect(loaded.manifest.deployRoot).toBe("/all-apps");
    } finally {
      rmSync(packed, { recursive: true, force: true });
    }
  });

  it("applies integration defaults without writing a deploy caller", () => {
    const cwd = writeApp({});
    try {
      const result = runSetup({ cwd });
      expect(result.exitCode).toBe(0);
      expect(result.lines).toContain("  deploy  off");
      expect(existsDirectory(path.join(cwd, ".github"))).toBe(false);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("rejects combining plan flags", () => {
    const logs: string[] = [];
    expect(runSetupCli(["--dry-run", "--check"], (line) => logs.push(line))).toBe(1);
    expect(logs.join("\n")).toContain("Use either --dry-run or --check.");
    const usage: string[] = [];
    expect(runSetupCli(["--nope"], (line) => usage.push(line))).toBe(1);
    expect(usage.join("\n")).toContain("Usage: framework-setup");
  });
});


function existsDirectory(directory: string): boolean {
  try {
    return statSync(directory).isDirectory();
  } catch {
    return false;
  }
}
