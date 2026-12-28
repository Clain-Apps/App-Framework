// Keeps this repository's shared agent files up to date with App-Framework.
// Managed by App-Framework: change it there, not here.
//
//   node scripts/framework-sync.mjs                     apply safe updates
//   node scripts/framework-sync.mjs --accept-breaking   also apply a breaking update
//   node scripts/framework-sync.mjs --overwrite         also replace files edited in this repository
//   node scripts/framework-sync.mjs --quiet             for commands and commits: speak only of news
//   node scripts/framework-sync.mjs --hook <event>      answer a Claude Code hook
//
// Set FRAMEWORK_SOURCE to a local App-Framework folder to try changes before they are pushed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const PUBLISHED_SOURCE = "https://raw.githubusercontent.com/Clain-Apps/App-Framework/main";
const RELEASE_FILE = "standards/agents/release.json";
const RULES_FILE = "standards/agents/rules.md";
const RECORD_FILE = "framework.lock.json";
const RULES_TARGET = "AGENTS.md";
const BLOCK_START = "<!-- BEGIN:framework-rules -->";
const BLOCK_END = "<!-- END:framework-rules -->";
// Claude reads AGENTS.md only when none of these exist.
const FILES_THAT_HIDE_RULES = ["CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md"];

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function syncWithFramework({ acceptBreaking, overwrite }) {
  const source = chooseSource();
  const release = JSON.parse(await readFromFramework(source, RELEASE_FILE));
  const record = readRecord();
  const pending = release.releases.filter((entry) => isNewer(entry.version, record.version));
  const breaking = pending.filter((entry) => entry.breaking);

  if (breaking.length > 0 && record.version !== undefined && !acceptBreaking) {
    return reportBreakingUpdate(record.version, release.version, pending);
  }

  const updates = [
    ...(await planUpdates(source, release.files)),
    ...planRemovals(release.files, record),
  ];
  const edited = updates.filter((update) => isEditedHere(update, record));
  if (edited.length > 0 && !overwrite) return reportEditedFiles(edited, release.version);

  const changed = updates.filter((update) => update.current !== update.next);
  for (const update of changed) writeUpdate(update);
  writeRecord(release.version, updates);
  const report = reportApplied(record.version, release.version, pending, changed);
  return {
    ...report,
    owner: [...report.owner, ...warnAboutHiddenRules(release.files)],
  };
}

function chooseSource() {
  if (process.env.FRAMEWORK_SOURCE) return process.env.FRAMEWORK_SOURCE;
  // App-Framework follows its own working copy.
  return existsSync(path.join(repositoryRoot, RELEASE_FILE)) ? repositoryRoot : PUBLISHED_SOURCE;
}

async function readFromFramework(source, file) {
  if (!source.startsWith("https://"))
    return normalise(readFileSync(path.join(source, file), "utf8"));
  const response = await globalThis.fetch(`${source}/${file}`, {
    signal: globalThis.AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return normalise(await response.text());
}

async function planUpdates(source, files) {
  const rules = await readFromFramework(source, RULES_FILE);
  const agentsFile = readLocal(RULES_TARGET);
  const updates = [
    {
      target: RULES_TARGET,
      current: agentsFile,
      next: placeBlock(agentsFile, rules),
      managedCurrent: readBlock(agentsFile),
      managedNext: readBlock(placeBlock(agentsFile, rules)),
    },
  ];
  for (const file of files) {
    const current = readLocal(file.target);
    const next = await readFromFramework(source, file.source);
    updates.push({
      target: file.target,
      current,
      next,
      managedCurrent: current,
      managedNext: next,
    });
  }
  return updates;
}

// A file the framework once wrote and no longer lists is removed from the repository.
function planRemovals(files, record) {
  const kept = new Set([RULES_TARGET, ...files.map((file) => file.target)]);
  return Object.keys(record.files)
    .filter((target) => !kept.has(target))
    .map((target) => {
      const current = readLocal(target);
      return {
        target,
        current,
        next: undefined,
        managedCurrent: current,
        managedNext: undefined,
      };
    });
}

function placeBlock(document, rules) {
  const block = `${BLOCK_START}\n\n${rules.trim()}\n\n${BLOCK_END}`;
  if (document === undefined) return `# Agent instructions\n\n${block}\n`;
  if (readBlock(document) !== undefined) {
    const start = document.indexOf(BLOCK_START);
    const end = document.indexOf(BLOCK_END) + BLOCK_END.length;
    return document.slice(0, start) + block + document.slice(end);
  }
  const firstSection = document.indexOf("\n## ");
  if (firstSection === -1) return `${document.trimEnd()}\n\n${block}\n`;
  return `${document.slice(0, firstSection)}\n${block}\n${document.slice(firstSection)}`;
}

function readBlock(document) {
  if (document === undefined) return undefined;
  const start = document.indexOf(BLOCK_START);
  const end = document.indexOf(BLOCK_END);
  return start === -1 || end < start ? undefined : document.slice(start, end);
}

// Edited here means: it differs from what the framework last wrote, and from what it would write now.
function isEditedHere(update, record) {
  if (update.managedCurrent === undefined || update.managedCurrent === update.managedNext) {
    return false;
  }
  return record.files[update.target] !== fingerprint(update.managedCurrent);
}

function writeUpdate(update) {
  const file = path.join(repositoryRoot, update.target);
  if (update.next === undefined) return rmSync(file);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, update.next);
}

function readRecord() {
  const text = readLocal(RECORD_FILE);
  return text === undefined ? { version: undefined, files: {} } : JSON.parse(text);
}

function writeRecord(version, updates) {
  const files = Object.fromEntries(
    updates
      .filter((update) => update.managedNext !== undefined)
      .map((update) => [update.target, fingerprint(update.managedNext)]),
  );
  const text = `${JSON.stringify({ version, files }, null, 2)}\n`;
  if (readLocal(RECORD_FILE) !== text) writeFileSync(path.join(repositoryRoot, RECORD_FILE), text);
}

// Each report separates what the owner should see from what the agent should do about it.
function reportApplied(previousVersion, version, pending, changed) {
  if (changed.length === 0) {
    return { owner: [], agent: [`Shared rules are up to date (${version}).`] };
  }
  return {
    owner: [
      `UPDATED shared rules from ${previousVersion ?? "nothing"} to ${version}.`,
      ...pending.map((entry) => `  ${entry.version}: ${entry.summary}`),
      `Files changed: ${changed.map(describeChange).join(", ")}`,
    ],
    agent: [
      "Tell the owner about this update in your reply. Read the new AGENTS.md before carrying on,",
      "and commit these files separately from your other work.",
    ],
  };

  function describeChange(update) {
    return update.next === undefined ? `${update.target} (removed)` : update.target;
  }
}

function reportBreakingUpdate(previousVersion, version, pending) {
  return {
    owner: [
      `BREAKING App-Framework update waiting: ${previousVersion} to ${version}. Nothing was changed.`,
      ...pending.flatMap((entry) => [
        `  ${entry.version}${entry.breaking ? " (breaking)" : ""}: ${entry.summary}`,
        ...(entry.migration ? [`    This repository must: ${entry.migration}`] : []),
      ]),
    ],
    agent: [
      "In your reply, explain this to the owner, say what would conflict here, and ask whether to",
      "update. Only after a yes: node scripts/framework-sync.mjs --accept-breaking",
    ],
  };
}

function reportEditedFiles(edited, version) {
  return {
    owner: [
      `App-Framework ${version} was NOT applied: these were edited in this repository:`,
      ...edited.map((update) => `  ${update.target}`),
    ],
    agent: [
      "Show the owner the difference and ask whether to keep the edit (move it to App-Framework, or",
      "outside the managed block) or replace it: node scripts/framework-sync.mjs --overwrite",
    ],
  };
}

function warnAboutHiddenRules(files) {
  const managed = new Set(files.map((file) => file.target));
  return FILES_THAT_HIDE_RULES.filter(
    (file) => !managed.has(file) && existsSync(path.join(repositoryRoot, file)),
  ).map((file) => `${file} stops Claude reading AGENTS.md. Move its rules there and delete it.`);
}

// A hook answers in JSON so that Claude Code can show the owner a message of its own.
function printReport({ owner, agent }) {
  const hookEvent = readHookEvent();
  // Commands and messages are frequent, so they stay silent until there is something to say.
  const speaksOnlyOfNews = process.argv.includes("--quiet") || hookEvent === "UserPromptSubmit";
  if (speaksOnlyOfNews && owner.length === 0) return;
  const everything = [...owner, ...agent].join("\n");
  if (hookEvent === undefined) return console.log(everything);
  console.log(
    JSON.stringify({
      ...(owner.length > 0 ? { systemMessage: owner.join("\n") } : {}),
      hookSpecificOutput: { hookEventName: hookEvent, additionalContext: everything },
    }),
  );

  function readHookEvent() {
    const flag = process.argv.indexOf("--hook");
    return flag === -1 ? undefined : (process.argv[flag + 1] ?? "SessionStart");
  }
}

function readLocal(file) {
  const location = path.join(repositoryRoot, file);
  return existsSync(location) ? normalise(readFileSync(location, "utf8")) : undefined;
}

function normalise(text) {
  return text.replaceAll("\r\n", "\n");
}

function fingerprint(text) {
  return createHash("sha256").update(text.trim()).digest("hex").slice(0, 16);
}

function isNewer(version, than) {
  if (than === undefined) return true;
  return version.localeCompare(than, undefined, { numeric: true }) > 0;
}

// A build server must test what was committed, so a command never updates files there.
const isBuildServerCommand = process.argv.includes("--quiet") && Boolean(process.env.CI);

if (!isBuildServerCommand) {
  try {
    const report = await syncWithFramework({
      acceptBreaking: process.argv.includes("--accept-breaking"),
      overwrite: process.argv.includes("--overwrite"),
    });
    printReport(report);
  } catch (error) {
    // Being offline must not stop the work.
    const reason = error instanceof Error ? error.message : "unknown error";
    printReport({
      owner: [`Could not check App-Framework for updates (${reason}).`],
      agent: ["Carry on, and tell the owner."],
    });
  }
}
