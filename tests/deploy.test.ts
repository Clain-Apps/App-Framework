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
  templateRepository: string;
};

describe("application deployment workflow", () => {
  const document = parse(workflow) as {
    on?: { workflow_call?: { inputs?: Record<string, { required?: boolean }>; secrets?: Record<string, unknown> } };
    jobs?: { deploy?: { if?: string; env?: Record<string, string>; steps?: Array<{ name?: string }> } };
  };

  it("is the shared deploy and only requires the SSH key secret", () => {
    expect(Object.keys(document.on ?? {})).toEqual(["workflow_call"]);
    expect(Object.keys(document.on?.workflow_call?.secrets ?? {})).toEqual(["VPS_SSH_KEY"]);
    expect(document.on?.workflow_call?.inputs?.profile?.required).toBe(false);
    expect(document.jobs?.deploy?.env).toMatchObject({
      VPS_HOST: "195.114.14.111",
      VPS_USER: "root",
      DEPLOY_ROOT: "/all-apps",
    });
    expect(workflow).toContain("framework.config.json");
    expect(workflow).toContain("systemctl enable");
    expect(workflow).toContain("npm start");
    expect(document.jobs?.deploy?.if).toContain(manifest.templateRepository);
  });
});

describe("static compatibility wrapper", () => {
  const document = parse(wrapper) as { jobs?: { deploy?: { uses?: string } } };

  it("calls the canonical workflow", () => {
    expect(document.jobs?.deploy?.uses).toBe("Clain-Apps/App-Framework/.github/workflows/deploy.yml@main");
  });
});

describe("deploy tag procedure", () => {
  it("prints the deploy-v1 commands and does not create a tag", () => {
    const result = spawnSync(process.execPath, [path.join(root, "scripts", "verify-deploy-tag.mjs")], {
      cwd: root,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
  });
});
