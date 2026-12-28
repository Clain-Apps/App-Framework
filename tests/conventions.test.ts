import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Release = {
  version: string;
  breaking: boolean;
  migration?: string;
  fingerprint?: string;
};
type ReleaseFile = {
  version: string;
  files: { source: string; target: string }[];
  releases: Release[];
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const release = JSON.parse(
  read(root, "standards/agents/release.json"),
) as ReleaseFile;

function read(directory: string, file: string): string {
  return readFileSync(path.join(directory, file), "utf8").replaceAll(
    "\r\n",
    "\n",
  );
}

function makeFramework(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "framework-source-"));
  for (const file of [
    "standards/agents",
    ...release.files.map((entry) => entry.source),
  ]) {
    cpSync(path.join(root, file), path.join(directory, file), {
      recursive: true,
    });
  }
  return directory;
}

function makeApplication(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "framework-application-"));
  mkdirSync(path.join(directory, "scripts"));
  cpSync(
    path.join(root, "scripts/framework-sync.mjs"),
    path.join(directory, "scripts/framework-sync.mjs"),
  );
  writeFileSync(
    path.join(directory, "AGENTS.md"),
    "# Sample\n\n## Product\n\nKeep this.\n",
  );
  return directory;
}

function sync(
  application: string,
  framework: string,
  ...flags: string[]
): string {
  const result = spawnSync(
    process.execPath,
    ["scripts/framework-sync.mjs", ...flags],
    {
      cwd: application,
      env: { ...process.env, CI: "", FRAMEWORK_SOURCE: framework },
      encoding: "utf8",
    },
  );
  return result.stdout;
}

function publish(framework: string, rule: string, breaking: boolean): void {
  const rules = read(framework, "standards/agents/rules.md");
  writeFileSync(
    path.join(framework, "standards/agents/rules.md"),
    `${rules}\n- ${rule}\n`,
  );
  const next = JSON.parse(
    read(framework, "standards/agents/release.json"),
  ) as ReleaseFile;
  const version = breaking ? "99.0.0" : "98.0.0";
  next.releases.unshift({ version, breaking, migration: "Rename things." });
  next.version = version;
  writeFileSync(
    path.join(framework, "standards/agents/release.json"),
    JSON.stringify(next),
  );
}

function withFrameworkAndApplication(
  run: (framework: string, application: string) => void,
): void {
  const framework = makeFramework();
  const application = makeApplication();
  try {
    sync(application, framework);
    run(framework, application);
  } finally {
    rmSync(framework, { recursive: true, force: true });
    rmSync(application, { recursive: true, force: true });
  }
}

describe("shared agent rules", () => {
  it("records a new release whenever the shared content changes", () => {
    const content = [
      "standards/agents/rules.md",
      ...release.files.map((entry) => entry.source),
    ]
      .map((file) => read(root, file))
      .join("\n");
    const fingerprint = createHash("sha256")
      .update(content)
      .digest("hex")
      .slice(0, 16);
    expect(release.releases[0]?.version).toBe(release.version);
    expect(release.releases[0]?.fingerprint).toBe(fingerprint);
  });

  it("keeps this repository's own copy current", () => {
    expect(read(root, "AGENTS.md")).toContain(
      read(root, "standards/agents/rules.md").trim(),
    );
  });

  it("tells agents about every module an application can use", () => {
    const manifest = JSON.parse(read(root, "capabilities/manifest.json")) as {
      capabilities: { id: string; selectable: boolean }[];
    };
    const rules = read(root, "standards/agents/rules.md");
    for (const { id } of manifest.capabilities.filter((capability) => capability.selectable)) {
      expect(rules).toContain(`| \`${id}\``);
    }
  });

  // Application repositories format AGENTS.md on commit, and a changed block reads as their edit.
  it("lines up its table columns, so that a formatter leaves the rules alone", () => {
    const tableRows = read(root, "standards/agents/rules.md")
      .split("\n")
      .filter((line) => line.startsWith("|"));
    expect(new Set(tableRows.map((row) => row.length)).size).toBeLessThanOrEqual(1);
  });

  it("adds the rules without removing the application's own instructions", () => {
    withFrameworkAndApplication((framework, application) => {
      expect(read(application, "AGENTS.md")).toContain("## Shared rules");
      expect(read(application, "AGENTS.md")).toContain("Keep this.");
      expect(sync(application, framework)).toContain("up to date");
    });
  });

  it("applies a safe update and says so", () => {
    withFrameworkAndApplication((framework, application) => {
      publish(framework, "A new safe rule.", false);
      expect(sync(application, framework)).toContain(
        `UPDATED shared rules from ${release.version} to 98.0.0`,
      );
      expect(read(application, "AGENTS.md")).toContain("A new safe rule.");
    });
  });

  it("holds a breaking update until the owner accepts it", () => {
    withFrameworkAndApplication((framework, application) => {
      publish(framework, "A breaking rule.", true);
      expect(sync(application, framework)).toContain("BREAKING");
      expect(read(application, "AGENTS.md")).not.toContain("A breaking rule.");
      sync(application, framework, "--accept-breaking");
      expect(read(application, "AGENTS.md")).toContain("A breaking rule.");
    });
  });

  it("does not replace an edit made in the application without being told to", () => {
    withFrameworkAndApplication((framework, application) => {
      const edited = read(application, "AGENTS.md").replace(
        "### Simplicity",
        "### My own",
      );
      writeFileSync(path.join(application, "AGENTS.md"), edited);
      publish(framework, "A new safe rule.", false);
      expect(sync(application, framework)).toContain("NOT applied");
      expect(read(application, "AGENTS.md")).toBe(edited);
      sync(application, framework, "--overwrite");
      expect(read(application, "AGENTS.md")).toContain("### Simplicity");
    });
  });

  it("removes a file the framework no longer lists", () => {
    withFrameworkAndApplication((framework, application) => {
      publish(framework, "A new safe rule.", false);
      const next = JSON.parse(
        read(framework, "standards/agents/release.json"),
      ) as ReleaseFile;
      next.files = next.files.filter(
        (entry) => entry.target !== ".claude/settings.json",
      );
      writeFileSync(
        path.join(framework, "standards/agents/release.json"),
        JSON.stringify(next),
      );
      expect(sync(application, framework)).toContain(
        ".claude/settings.json (removed)",
      );
      expect(existsSync(path.join(application, ".claude/settings.json"))).toBe(
        false,
      );
    });
  });

  it("warns about a file that hides the rules from Claude", () => {
    withFrameworkAndApplication((framework, application) => {
      writeFileSync(path.join(application, "CLAUDE.local.md"), "Mine.\n");
      expect(sync(application, framework)).toContain(
        "CLAUDE.local.md stops Claude reading",
      );
    });
  });

  it("gives the Claude hook a message for the owner only when there is news", () => {
    withFrameworkAndApplication((framework, application) => {
      expect(
        JSON.parse(sync(application, framework, "--hook")),
      ).not.toHaveProperty("systemMessage");
      publish(framework, "A new safe rule.", false);
      const answer = JSON.parse(
        sync(application, framework, "--hook"),
      ) as Record<string, string>;
      expect(answer.systemMessage).toContain(
        `UPDATED shared rules from ${release.version} to 98.0.0`,
      );
    });
  });

  it("says nothing to a command until there is news", () => {
    withFrameworkAndApplication((framework, application) => {
      expect(sync(application, framework, "--quiet")).toBe("");
      publish(framework, "A new safe rule.", false);
      expect(sync(application, framework, "--quiet")).toContain(
        "UPDATED shared rules",
      );
    });
  });

  it("flags an update on the message that comes after it was published", () => {
    withFrameworkAndApplication((framework, application) => {
      expect(sync(application, framework, "--hook", "UserPromptSubmit")).toBe(
        "",
      );
      publish(framework, "A new safe rule.", false);
      const answer = JSON.parse(
        sync(application, framework, "--hook", "UserPromptSubmit"),
      ) as {
        systemMessage: string;
        hookSpecificOutput: { hookEventName: string };
      };
      expect(answer.systemMessage).toContain("UPDATED shared rules");
      expect(answer.hookSpecificOutput.hookEventName).toBe("UserPromptSubmit");
    });
  });
});
