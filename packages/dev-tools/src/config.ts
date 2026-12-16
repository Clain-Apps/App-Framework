import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { workflowRefPattern, type Capability, type CapabilityManifest } from "./capabilities.js";

export const CONFIG_FILE = "framework.config.json";
export const DEPLOY_CALLER_MARKER = "# managed-by: @app-framework/dev-tools deploy";
export const LEGACY_DEPLOY_CALLER_MARKER = "# managed-by: @app-framework/dev-tools deploy-static";
export const DEPLOY_CAPABILITY_ID = "deploy";
export const LEGACY_DEPLOY_CAPABILITY_ID = "deploy-static";

const RETIRED_SETTINGS: Record<string, string> = {
  profile:
    "profile is no longer used. The shared deploy workflow treats an app with a start script as a server and any other app as a static site.",
  deploy:
    "deploy settings are no longer used. The shared deploy workflow works out the build, the start command, and the address from the repository.",
};

export type ConsumerConfig = {
  capabilities?: Record<string, boolean>;
  workflowRef?: string;
};

export type ConfigReadResult =
  | { status: "missing" }
  | { status: "invalid"; errors: string[] }
  | { status: "ok"; config: ConsumerConfig; text: string };

export function readConsumerConfig(cwd: string): ConfigReadResult {
  const file = path.join(cwd, CONFIG_FILE);
  if (!existsSync(file)) return { status: "missing" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return { status: "invalid", errors: ["framework.config.json is not valid JSON."] };
  }
  const result = parseConsumerConfig(parsed);
  if (!result.ok) return { status: "invalid", errors: result.errors };
  return { status: "ok", config: result.config, text: readFileSync(file, "utf8") };
}

export function parseConsumerConfig(value: unknown): { ok: true; config: ConsumerConfig } | { ok: false; errors: string[] } {
  if (!isRecord(value)) return { ok: false, errors: ["framework.config.json must be an object."] };
  const errors: string[] = [];
  for (const key of Object.keys(value)) {
    const retired = RETIRED_SETTINGS[key];
    if (retired !== undefined) errors.push(retired);
    else if (!["capabilities", "workflowRef"].includes(key)) errors.push(`${key} is not a framework setting.`);
  }
  let capabilities: Record<string, boolean> | undefined;
  if (value.capabilities !== undefined) {
    if (!isRecord(value.capabilities)) errors.push("capabilities must be an object.");
    else {
      capabilities = {};
      for (const [key, entry] of Object.entries(value.capabilities)) {
        if (typeof entry !== "boolean") errors.push(`capabilities.${key} must be a boolean.`);
        else capabilities[key] = entry;
      }
    }
  }
  let workflowRef: string | undefined;
  if (value.workflowRef !== undefined) {
    if (typeof value.workflowRef !== "string") errors.push("workflowRef must be a string.");
    else workflowRef = value.workflowRef;
  }
  if (errors.length > 0) return { ok: false, errors };
  const config: ConsumerConfig = {};
  if (capabilities !== undefined) config.capabilities = capabilities;
  if (workflowRef !== undefined) config.workflowRef = workflowRef;
  return { ok: true, config };
}

export function integrationDefaults(): ConsumerConfig {
  return {
    capabilities: {
      "app-config": true,
      "cursor-standards": true,
      "dev-tools": true,
      ui: true,
    },
  };
}

export function renderConsumerConfig(config: ConsumerConfig): string {
  const body: Record<string, unknown> = {};
  if (config.capabilities !== undefined) {
    body.capabilities = Object.fromEntries(
      Object.entries(config.capabilities).sort(([left], [right]) => left.localeCompare(right)),
    );
  }
  if (config.workflowRef !== undefined) body.workflowRef = config.workflowRef;
  return `${JSON.stringify(body, null, 2)}\n`;
}

export function canonicalCapabilityId(id: string): string {
  return id === LEGACY_DEPLOY_CAPABILITY_ID ? DEPLOY_CAPABILITY_ID : id;
}

export function isManagedDeployCaller(text: string): boolean {
  const normalized = text.replaceAll("\r\n", "\n");
  return (
    normalized.startsWith(`${DEPLOY_CALLER_MARKER}\n`) ||
    normalized.startsWith(`${LEGACY_DEPLOY_CALLER_MARKER}\n`)
  );
}

export function selectCapabilities(
  manifest: CapabilityManifest,
  config: ConsumerConfig,
): { selected: Set<string>; errors: string[] } {
  const applicable = selectableCapabilities(manifest);
  if (config.capabilities === undefined) {
    const selected = new Set(
      applicable
        .filter((capability) => capability.enablement === "mandatory" || capability.enablement === "default-enabled")
        .map((capability) => capability.id),
    );
    if (config.workflowRef !== undefined) selected.add(DEPLOY_CAPABILITY_ID);
    return { selected, errors: [] };
  }

  const errors: string[] = [];
  const declared = canonicalizeCapabilityFlags(config.capabilities, errors);
  const selected = new Set<string>();
  for (const [id, enabled] of Object.entries(declared)) {
    const capability = manifest.capabilities.find((item) => item.id === id);
    if (capability === undefined) {
      errors.push(`${id} is not an implemented capability.`);
      continue;
    }
    if (!capability.selectable) {
      errors.push(`${id} is maintained in App-Framework and cannot be selected.`);
      continue;
    }
    if (enabled) selected.add(id);
  }
  if (declared[DEPLOY_CAPABILITY_ID] === undefined && config.workflowRef !== undefined) {
    selected.add(DEPLOY_CAPABILITY_ID);
  }
  for (const capability of applicable) {
    if (capability.enablement === "mandatory" && declared[capability.id] !== true) {
      errors.push(`${capability.id} is mandatory.`);
    }
  }
  return { selected, errors };
}

export function selectableCapabilities(manifest: CapabilityManifest): Capability[] {
  return manifest.capabilities.filter((capability) => capability.selectable);
}

export function validateDeploySelection(
  manifest: CapabilityManifest,
  config: ConsumerConfig,
  selected: ReadonlySet<string>,
): string[] {
  const errors: string[] = [];
  if (!selected.has(DEPLOY_CAPABILITY_ID)) {
    if (config.workflowRef !== undefined) errors.push("workflowRef is set while deploy is off.");
    return errors;
  }
  if (config.workflowRef === undefined) {
    errors.push(
      'deploy requires workflowRef. Use "main".',
    );
  } else if (!workflowRefPattern(manifest).test(config.workflowRef)) {
    errors.push(`workflowRef "${config.workflowRef}" is not a supported ref.`);
  }
  return errors;
}

export function selectedNpmPackages(
  manifest: CapabilityManifest,
  selected: ReadonlySet<string>,
): Array<{
  id: string;
  packageName: string;
  version: string;
  dependencyField: "dependencies" | "devDependencies";
  status: "unpublished" | "available";
  sourceUrl?: string;
}> {
  const packages: Array<{
    id: string;
    packageName: string;
    version: string;
    dependencyField: "dependencies" | "devDependencies";
    status: "unpublished" | "available";
    sourceUrl?: string;
  }> = [];
  for (const capability of manifest.capabilities) {
    if (!selected.has(capability.id) || capability.distribution.mechanism !== "npm") continue;
    packages.push({
      id: capability.id,
      packageName: capability.distribution.packageName,
      version: capability.version,
      dependencyField: capability.distribution.dependencyField,
      status: capability.distribution.status,
      ...(capability.distribution.sourceUrl === undefined ? {} : { sourceUrl: capability.distribution.sourceUrl }),
    });
  }
  return packages;
}

export function enableCapability(
  manifest: CapabilityManifest,
  config: ConsumerConfig,
  id: string,
): ConsumerConfig {
  const requested = canonicalCapabilityId(id);
  const capabilities: Record<string, boolean> = { ...(config.capabilities ?? {}) };
  if (config.capabilities === undefined) {
    for (const selected of selectCapabilities(manifest, config).selected) capabilities[selected] = true;
  }
  delete capabilities[LEGACY_DEPLOY_CAPABILITY_ID];
  capabilities[requested] = true;
  return { ...config, capabilities };
}

function canonicalizeCapabilityFlags(
  capabilities: Record<string, boolean>,
  errors: string[],
): Record<string, boolean> {
  const declared: Record<string, boolean> = {};
  for (const [id, enabled] of Object.entries(capabilities)) {
    const canonical = canonicalCapabilityId(id);
    const existing = declared[canonical];
    if (existing !== undefined && existing !== enabled) {
      errors.push("deploy-static is an alias of deploy and cannot disagree with it.");
      continue;
    }
    declared[canonical] = enabled;
  }
  return declared;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
