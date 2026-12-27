// Keeps this repository's shared agent files up to date with App-Framework.
// Managed by App-Framework: change it there, not here.
//
//   node scripts/framework-sync.mjs                     apply safe updates
//   node scripts/framework-sync.mjs --accept-breaking   also apply a breaking update
//   node scripts/framework-sync.mjs --overwrite         also replace files edited in this repository
//
// Set FRAMEWORK_SOURCE to a local App-Framework folder to try changes before they are pushed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

  const updates = await planUpdates(source, release.files);
  const edited = updates.filter((update) => isEditedHere(update, record));
  if (edited.length > 0 && !overwrite) return reportEditedFiles(edited, release.version);

  const changed = updates.filter((update) => update.current !== update.next);
  for (const update of changed) writeUpdate(update);
  writeRecord(release.version, updates);
  return reportApplied(record.version, release.version, pending, changed);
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
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, update.next);
}

function readRecord() {
  const text = readLocal(RECORD_FILE);
  return text === undefined ? { version: undefined, files: {} } : JSON.parse(text);
}

function writeRecord(version, updates) {
  const files = Object.fromEntries(
    updates.map((update) => [update.target, fingerprint(update.managedNext)]),
  );
  const text = `${JSON.stringify({ version, files }, null, 2)}\n`;
  if (readLocal(RECORD_FILE) !== text) writeFileSync(path.join(repositoryRoot, RECORD_FILE), text);
}

function reportApplied(previousVersion, version, pending, changed) {
  if (changed.length === 0) return [`Shared rules are up to date (${version}).`];
  return [
    `UPDATED shared rules from ${previousVersion ?? "nothing"} to ${version}.`,
    ...pending.map((entry) => `  ${entry.version}: ${entry.summary}`),
    `Files changed: ${changed.map((update) => update.target).join(", ")}`,
    "Tell the owner about this update in your reply. Read the new AGENTS.md before carrying on,",
    "and commit these files separately from your other work.",
  ];
}

function reportBreakingUpdate(previousVersion, version, pending) {
  return [
    `BREAKING App-Framework update waiting: ${previousVersion} to ${version}. Nothing was changed.`,
    ...pending.flatMap((entry) => [
      `  ${entry.version}${entry.breaking ? " (breaking)" : ""}: ${entry.summary}`,
      ...(entry.migration ? [`    This repository must: ${entry.migration}`] : []),
    ]),
    "In your reply, explain this to the owner, say what would conflict here, and ask whether to",
    "update. Only after a yes: node scripts/framework-sync.mjs --accept-breaking",
  ];
}

function reportEditedFiles(edited, version) {
  return [
    `App-Framework ${version} was NOT applied: these were edited in this repository:`,
    ...edited.map((update) => `  ${update.target}`),
    "Show the owner the difference and ask whether to keep the edit (move it to App-Framework, or",
    "outside the managed block) or replace it: node scripts/framework-sync.mjs --overwrite",
  ];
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

try {
  const lines = await syncWithFramework({
    acceptBreaking: process.argv.includes("--accept-breaking"),
    overwrite: process.argv.includes("--overwrite"),
  });
  console.log(lines.join("\n"));
} catch (error) {
  // Being offline must not stop the work.
  const reason = error instanceof Error ? error.message : "unknown error";
  console.log(`Could not check App-Framework for updates (${reason}). Carry on, and say so.`);
}
