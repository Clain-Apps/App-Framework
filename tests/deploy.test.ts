import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(path.join(root, ".github/workflows/deploy.yml"), "utf8");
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
    expect(document.on?.workflow_call?.inputs).toBeUndefined();
    expect(document.jobs?.deploy?.env).toMatchObject({
      VPS_HOST: "195.114.14.111",
      VPS_USER: "root",
      DEPLOY_ROOT: "/all-apps",
      DOMAIN: "clain.au",
      HOME_APP: "AppHub",
    });
    expect(document.jobs?.deploy?.if).toBe("github.repository != 'Clain-Apps/App-Framework'");
    expect(document.jobs?.deploy?.if).not.toContain(manifest.templateRepository);
  });

  it("reads no deploy settings from the application", () => {
    expect(workflow).not.toContain("framework.config.json");
    expect(workflow).toContain("GITHUB_REPOSITORY#*/");
  });

  it("gives only an app that uses the database package a database, backed up before migrating", () => {
    expect(workflow).toContain('dependencies?.["@app-framework/database"]');
    expect(workflow).toContain('if [[ "${APP_USES_DATABASE}" == "true" ]]; then');
    const backup = workflow.indexOf('/usr/local/bin/app-databases-backup "${APP_NAME}"');
    expect(backup).toBeGreaterThan(-1);
    expect(workflow.indexOf("prisma migrate deploy")).toBeGreaterThan(backup);
  });

  it("runs server apps on PORT and routes every app through Caddy", () => {
    expect(workflow).toContain("Environment=PORT=");
    expect(workflow).toContain("npm start");
    expect(workflow).toContain("reverse_proxy 127.0.0.1:");
    expect(workflow).toContain("file_server");
    expect(workflow).toContain("import /etc/caddy/sites/*.caddy");
    expect(workflow).toContain("redir https://");
    expect(workflow).toContain("apphub.clain.au");
  });
});
