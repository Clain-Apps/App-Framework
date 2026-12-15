import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
const wrapper = readFileSync(path.join(root, ".github/workflows/deploy-static.yml"), "utf8");
const manifest = JSON.parse(readFileSync(path.join(root, "capabilities/manifest.json"), "utf8")) as {
  repository: string;
  templateRepository: string;
  deployRoot: string;
};

function bashExecutable(): string {
  const candidates = process.platform === "win32" ? ["C:\\Program Files\\Git\\bin\\bash.exe", "bash"] : ["bash"];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["-c", "echo ok"], { encoding: "utf8" });
    if (probe.status === 0 && probe.stdout.includes("ok")) return candidate;
  }
  throw new Error("bash is required to test the input checks");
}

const bashBin = bashExecutable();

function inputChecks(): string {
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes("# BEGIN check-inputs"));
  const end = lines.findIndex((line) => line.includes("# END check-inputs"));
  if (start < 0 || end < 0 || end <= start) throw new Error("check-inputs markers are missing");
  const block = lines.slice(start + 1, end);
  const indent = Math.min(...block.filter((line) => line.trim() !== "").map((line) => line.match(/^ */)?.[0].length ?? 0));
  return `set -euo pipefail\n${block.map((line) => line.slice(indent)).join("\n")}\n`;
}

const validInputs = {
  VPS_SSH_KEY: "key",
  VPS_KNOWN_HOSTS: "host",
  VPS_HOST: "vps.example",
  VPS_USER: "deploy",
  DEPLOY_ROOT: "/all-apps",
  DEPLOY_PROFILE: "static",
  GITHUB_REPOSITORY: "Clain-Apps/Demo",
  OUTPUT_DIRECTORY: "out",
  ENTRY_FILE: "index.html",
};

function checkInputs(overrides: Record<string, string>) {
  const result = spawnSync(bashBin, ["-s"], {
    input: inputChecks(),
    encoding: "utf8",
    env: { ...process.env, MSYS_NO_PATHCONV: "1", MSYS2_ARG_CONV_EXCL: "*", ...validInputs, ...overrides },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("application deployment workflow", () => {
  const document = parse(workflow) as {
    on?: {
      workflow_call?: {
        inputs?: Record<string, { required?: boolean; default?: unknown }>;
        secrets?: Record<string, { required?: boolean }>;
      };
    };
    permissions?: { contents?: string };
    jobs?: { deploy?: { if?: string; permissions?: { contents?: string } } };
  };

  it("is a read-only workflow_call that skips the template and framework repositories", () => {
    expect(Object.keys(document.on ?? {})).toEqual(["workflow_call"]);
    expect(document.permissions).toEqual({ contents: "read" });
    expect(document.jobs?.deploy?.permissions).toEqual({ contents: "read" });
    expect(workflow).not.toContain("secrets: inherit");
    expect(document.jobs?.deploy?.if).toContain(manifest.templateRepository);
    expect(document.jobs?.deploy?.if).toContain(manifest.repository);
    expect(Object.keys(document.on?.workflow_call?.secrets ?? {}).sort()).toEqual(["VPS_KNOWN_HOSTS", "VPS_SSH_KEY"]);
    expect(document.on?.workflow_call?.inputs?.allow_root?.default).toBe(false);
  });

  it("syncs straight into the application directory without release folders", () => {
    expect(workflow).toContain(manifest.deployRoot);
    expect(workflow).toContain('"${OUTPUT_DIRECTORY}/" "${remote}:${APP_DIRECTORY}/"');
    expect(workflow).toContain("--exclude '/data/'");
    expect(workflow).toContain("StrictHostKeyChecking=yes");
    for (const removed of ["releases/", "current", "previous", "rollback"]) {
      expect(workflow, removed).not.toContain(removed);
    }
  });

  it("deploys each application into its own folder under the deploy root", () => {
    expect(checkInputs({}).stdout).toContain("Application directory is /all-apps/Demo");
    expect(checkInputs({ APP_NAME_INPUT: "allapps" }).stdout).toContain("Application directory is /all-apps/allapps");
  });

  it("refuses unsafe paths, root without allow_root, and server profiles without a unit", () => {
    const refused = [
      { DEPLOY_ROOT: "all-apps" },
      { DEPLOY_ROOT: "/all-apps/../etc" },
      { APP_NAME_INPUT: "../other" },
      { OUTPUT_DIRECTORY: "../out" },
      { VPS_USER: "root" },
      { VPS_HOST: "-oProxyCommand" },
      { VPS_SSH_KEY: "" },
      { DEPLOY_PROFILE: "container" },
      { DEPLOY_PROFILE: "node", SYSTEMD_UNIT: "" },
    ];
    for (const overrides of refused) {
      expect(checkInputs(overrides).status, JSON.stringify(overrides)).not.toBe(0);
    }
    expect(checkInputs({ VPS_USER: "root", ALLOW_ROOT: "true" }).status).toBe(0);
    expect(checkInputs({ DEPLOY_PROFILE: "node", SYSTEMD_UNIT: "allapps.service" }).status).toBe(0);
  });
});

describe("static compatibility wrapper", () => {
  const document = parse(wrapper) as { jobs?: { deploy?: { uses?: string; with?: Record<string, string> } } };

  it("calls the canonical workflow at main with the static profile", () => {
    expect(document.jobs?.deploy?.uses).toBe("Clain-Apps/App-Framework/.github/workflows/deploy.yml@main");
    expect(document.jobs?.deploy?.with?.profile).toBe("static");
    expect(document.jobs?.deploy?.with?.deploy_root).toBe("${{ inputs.deploy_root }}");
    expect(document.jobs?.deploy?.with).not.toHaveProperty("rollback");
  });
});

describe("deploy tag procedure", () => {
  it("prints the deploy-v1 commands and does not create a tag", () => {
    const result = spawnSync(process.execPath, [path.join(root, "scripts", "verify-deploy-tag.mjs")], {
      cwd: root,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("does not create or move a tag");
  });
});
