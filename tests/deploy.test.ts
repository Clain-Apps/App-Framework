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
        inputs?: Record<string, unknown>;
        secrets?: Record<string, { required?: boolean }>;
      };
    };
    jobs?: { deploy?: { if?: string; env?: Record<string, string> } };
  };

  it("hard-codes the server and only requires the SSH key secret", () => {
    expect(Object.keys(document.on ?? {})).toEqual(["workflow_call"]);
    expect(Object.keys(document.on?.workflow_call?.secrets ?? {})).toEqual(["VPS_SSH_KEY"]);
    expect(document.jobs?.deploy?.env).toMatchObject({
      VPS_HOST: "195.114.14.111",
      VPS_USER: "deploy",
      DEPLOY_ROOT: "/all-apps",
    });
    expect(document.on?.workflow_call?.inputs).not.toHaveProperty("vps_host");
    expect(document.on?.workflow_call?.inputs).not.toHaveProperty("vps_user");
    expect(document.on?.workflow_call?.inputs).not.toHaveProperty("deploy_root");
    expect(document.on?.workflow_call?.inputs).not.toHaveProperty("allow_root");
    expect(workflow).not.toContain("VPS_KNOWN_HOSTS");
    expect(workflow).toContain("ssh-keyscan -t ed25519");
    expect(document.jobs?.deploy?.if).toContain(manifest.templateRepository);
  });

  it("deploys each application into its own folder under /all-apps", () => {
    expect(checkInputs({}).stdout).toContain("Application directory is /all-apps/Demo");
    expect(checkInputs({ APP_NAME_INPUT: "AppHub" }).stdout).toContain("Application directory is /all-apps/AppHub");
  });

  it("refuses unsafe names and server profiles without a unit", () => {
    expect(checkInputs({ VPS_SSH_KEY: "" }).status).not.toBe(0);
    expect(checkInputs({ APP_NAME_INPUT: "../other" }).status).not.toBe(0);
    expect(checkInputs({ OUTPUT_DIRECTORY: "../out" }).status).not.toBe(0);
    expect(checkInputs({ DEPLOY_PROFILE: "container" }).status).not.toBe(0);
    expect(checkInputs({ DEPLOY_PROFILE: "node", SYSTEMD_UNIT: "" }).status).not.toBe(0);
    expect(checkInputs({ DEPLOY_PROFILE: "node", SYSTEMD_UNIT: "AppHub.service" }).status).toBe(0);
  });
});

describe("static compatibility wrapper", () => {
  const document = parse(wrapper) as { jobs?: { deploy?: { uses?: string; with?: Record<string, string> } } };

  it("calls the canonical workflow with only the SSH key secret", () => {
    expect(document.jobs?.deploy?.uses).toBe("Clain-Apps/App-Framework/.github/workflows/deploy.yml@main");
    expect(document.jobs?.deploy?.with?.profile).toBe("static");
    expect(document.jobs?.deploy?.with).not.toHaveProperty("vps_host");
    expect(wrapper).not.toContain("VPS_KNOWN_HOSTS");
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
