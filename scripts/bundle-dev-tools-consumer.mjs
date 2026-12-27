import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const built = pathToFileURL(path.join(root, "packages/dev-tools/dist/capabilities.js")).href;
const { loadCapabilityManifest } = await import(built);
loadCapabilityManifest();

const destination = path.join(root, "packages/dev-tools/dist/consumer");
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
cpSync(path.join(root, "capabilities/manifest.json"), path.join(destination, "manifest.json"));
