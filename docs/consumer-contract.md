# Consumer contract

How App-Template, and later each application, consumes this repository. The purpose of the repository is [`PROJECT-DEFINITION.md`](PROJECT-DEFINITION.md). Implementations stay here. An application does not copy package source, and it does not depend on this git history as a substitute for a published release.

The packages stay private until the npm scope in [`framework.scope.json`](../framework.scope.json) is confirmed and the first versions are published. The CLI reports that state. It does not add a `git` or `file` dependency. `framework setup` does not edit `package.json`. `framework adopt`, `framework add`, and `framework upgrade` install a selected package only when the manifest marks it `available`, using the application's current package manager. A major update is reported and is not applied.

## Select capabilities

Commit `framework.config.json` at the application root. The same file is used by applications created from App-Template and by existing applications that run `framework adopt`.

An application can adopt shared configuration, UI modules, and Cursor standards without deploying through App-Framework.

Omitting `capabilities` selects every mandatory and default-enabled capability: `app-config` (mandatory), `ui`, `dev-tools`, and `cursor-standards`. `deploy` is opt-in. It is selected when `workflowRef` is present, or when `capabilities.deploy` is true. `deploy-static` remains an alias of `deploy`. A mandatory capability cannot be turned off. `package-release` runs in App-Framework and is rejected if an application selects it. The retired `profile` and `deploy` settings are rejected with a message, because the shared workflow now works them out.

Existing-application adoption writes:

```json
{
  "capabilities": {
    "app-config": true,
    "cursor-standards": true,
    "dev-tools": true,
    "ui": true
  }
}
```

An application that also deploys through the shared workflow adds one line. A static site and a server app use the same file:

```json
{
  "workflowRef": "main"
}
```

`workflowRef` is `main`, `deploy-vN` (for example `deploy-v1`), or a frozen static pin `deploy-static-vN`. How the app is built, started, and addressed is decided by the shared workflow; see "Application deployment".

Setting `workflowRef` does not write a GitHub Actions caller. Run `framework deploy enable --dry-run` after the configuration is valid.

`framework modules` prints the manifest: id, class, enablement, distribution status, whether the application can select it, and whether it is on in the current configuration.

## Run the CLI

An existing application does not clone App-Framework. The first command downloads the published CLI. It works in Windows PowerShell, on Linux, and in GitHub Actions. npm is only the downloader. Adopt detects npm, pnpm, or yarn from `packageManager` or the lockfile and does not replace that package manager.

```bash
npm exec --yes --package=@app-framework/dev-tools -- framework adopt
```

Adopt writes `framework.config.json` when it is missing, copies Cursor standards, and, once the manifest marks the packages `available`, installs them and updates the lockfile. It adds a `framework` script when that name is free:

```json
{
  "scripts": {
    "framework": "framework",
    "framework:setup": "framework-setup",
    "framework:check": "framework-check"
  }
}
```

Later commands use the local dependency:

```bash
npm exec framework doctor
npm exec framework modules
npm exec framework add ui
npm exec framework upgrade --dry-run
npm exec framework upgrade
npm exec framework deploy enable --dry-run
npm exec framework deploy enable
```

`pnpm framework doctor` and `pnpm framework:setup` are the same commands when the application uses pnpm and the script exists. A global `npm install -g @app-framework/dev-tools` is optional. Application builds use the local dependency, not a global binary.

The bootstrap command cannot succeed until `@app-framework/dev-tools` is on the registry. That release is blocked while `scopeConfirmed` is false.

`framework-setup` and `framework-check` remain aliases. Setup applies the current `framework.config.json`. Check compares installed package versions. Prefer the `framework` commands for new scripts.

`--dry-run` prints the plan and writes nothing. A second `adopt` or `setup` run reports managed files as unchanged. `--check` on setup or upgrade compares without writing. Exit code 0 from setup means the configuration is valid, including when npm packages are reported as unpublished. Exit code 1 means the configuration is invalid, or a Framework-managed path conflicts with an application-owned file.

`framework doctor` reports one of: `not-integrated`, `integrated`, `update-available`, `configuration-drift`, `conflict`, `capability-unavailable`. An unpublished selected package is `capability-unavailable`, not `integrated`. An application-owned `deploy.yml` is a `conflict` when `deploy` is selected, and a reported existing system when it is not. A `workflowRef` without an enabled caller is `configuration-drift`.

Framework contributors, not applications, can run the built CLI from a checkout after `pnpm build`:

```bash
node packages/dev-tools/dist/bin/framework.js adopt --cwd <application> --dry-run
node packages/dev-tools/dist/bin/framework.js doctor --cwd <application>
```

`node scripts/sync-cursor-standards.mjs --target <application>` is a contributor shim for the standards copy. Applications use `framework adopt` or `framework upgrade`.

Adopt and setup do the following with the current manifest:

1. Validate `framework.config.json` against the capability names and, when deploy is selected, `workflowRef`.
2. Resolve each selected capability to the package, files, or workflow in the manifest, including runtime dependencies such as `semver` for dev-tools and the organisation deploy variables and secrets.
3. Copy `standards/cursor/rules` into `.cursor/rules/framework` and write `.cursor/framework-standards.json` with `version`, `source`, and `commit`. Files directly in that `framework` directory that are no longer in the standards set are removed. Other Cursor rules, including files in subfolders of `framework`, stay. Turning the capability off leaves a previous copy in place.
4. Do not write `.github/workflows/deploy.yml`. `framework deploy enable` writes that caller in a separate step. `--dry-run` prints the plan and any conflicting active workflows. `--approve-switch` archives a legacy workflow to `.github/workflow-archive/` and then writes the managed caller. The old file is not deleted. A managed caller starts with `# managed-by: @app-framework/dev-tools deploy`. The previous `deploy-static` marker is still recognised.

For an unpublished package the line is `blocked` and names the package version. No dependency is added. Once the manifest marks the package `available`, `framework adopt` and `framework add <module>` install that version with npm, pnpm, or yarn, whichever the application already uses, and update the lockfile. `framework upgrade` installs a newer compatible version and does not apply a major update. Setup still leaves `package.json` unchanged. Package versions are also compared by `framework-check`. Selected npm capabilities in `framework.config.json` are the required set. `appFramework.required` in `package.json` is a legacy fallback used only when `framework.config.json` is absent.

Application source, package manager, database, and backend architecture are preserved. Adopt does not enable `deploy` and does not write a caller.

## Packages

The packages are not on the npm registry yet. The [Packages workflow](../.github/workflows/packages.yml) builds each one and attaches it to a GitHub Release named `<name>-v<version>`. Install that file with any package manager. The lockfile records its checksum.

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/app-config-v0.1.0/app-framework-app-config-0.1.0.tgz
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/ui-v0.1.0/app-framework-ui-0.1.0.tgz
pnpm add -D https://github.com/Clain-Apps/App-Framework/releases/download/dev-tools-v0.1.0/app-framework-dev-tools-0.1.0.tgz
```

A published release is never replaced. To ship a change, bump the package version; the next push to `main` publishes the new release. An application moves to it by installing the new link.

The `framework` CLI still treats these packages as unpublished, because it installs from the npm registry only.

Selected npm capabilities in `framework.config.json` are the packages the checker treats as required. `appFramework.required` in `package.json` is read only when that file is absent. The checker reports a required package that is absent. It ignores unrelated dependencies.

### Interface

Load the stylesheet and register the elements from a browser. Style and markup use the tag names.

```ts
import { defineAppElements } from "@app-framework/ui";
import "@app-framework/ui/styles.css";

defineAppElements();
```

```html
<af-theme name="light">
  <af-heading level="1">Title</af-heading>
  <af-panel>Content</af-panel>
</af-theme>
```

`af-theme` accepts `light` or `dark`. `af-heading` uses `level` from 1 to 6. The package does not include routing, tabs, accordions, graphs, calendars, modals, or menus.

Next.js evaluates a client component on the server, where `HTMLElement` is missing, so call `defineAppElements()` inside `useEffect`. The package can be imported in that environment, and `defineAppElements()` returns without registering until `customElements` exists.

```tsx
"use client";

import { useEffect } from "react";
import { defineAppElements } from "@app-framework/ui";
import "@app-framework/ui/styles.css";

export function RegisterAppElements() {
  useEffect(() => {
    defineAppElements();
  }, []);
  return null;
}
```

Render `<af-theme>`, `<af-heading>`, and `<af-panel>` as tags. The browser upgrades them after registration. `af-heading` sets `role="heading"` and `aria-level` when it connects. The package does not depend on Next.js or React.

### Configuration

```ts
import { defineConfig, loadConfig, loadPublicConfig } from "@app-framework/app-config";

const definition = defineConfig({
  server: {
    DATABASE_URL: { kind: "url" },
  },
  public: {
    APP_NAME: { kind: "string" },
    APP_URL: { kind: "url" },
  },
});

const config = loadConfig(definition, process.env);
const publicConfig = loadPublicConfig(definition, process.env);
```

`loadConfig` returns `{ server, public }` or throws `ConfigError` with every problem. Server error text does not include the rejected value. `loadPublicConfig` reads only public keys. In browser code, call `loadPublicConfig`. `loadConfig` with `{ runtime: "browser" }` throws before it reads server values.

Supported field kinds are `string`, `number`, `boolean`, `url`, and `enum`. A field is required unless it sets `default` or `required: false`. Empty strings are missing. A key cannot appear in both sections.

## Application deployment

The shared implementation is [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml). Callers reference it. They do not copy it, and they pass nothing except the `VPS_SSH_KEY` secret. [`.github/workflows/deploy-static.yml`](../.github/workflows/deploy-static.yml) is a compatibility wrapper that calls `deploy.yml@main`.

```yaml
uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@main
```

```yaml
uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@deploy-v1
```

```yaml
uses: Clain-Apps/App-Framework/.github/workflows/deploy-static.yml@deploy-static-v1
```

`main` runs the workflow currently on the protected default branch. A reviewed fix applies on the next deploy without editing the caller. A breaking change on `main` also applies on that next run. Use `main` while iterating. Production callers pin `deploy-v1`.

`deploy-v1` is the production pin after the tag exists on `Clain-Apps/App-Framework`. It is not a tag in this repository yet. Do not point a production caller at `deploy-v1` until `node scripts/verify-deploy-tag.mjs` has been followed and the tag has been pushed. The script prints the commands and does not create a tag. Cut the tag from a commit on the default branch that contains `deploy.yml`:

```bash
git fetch origin main
git rev-parse origin/main:.github/workflows/deploy.yml
git tag -a deploy-v1 origin/main -m "Application deployment workflow deploy-v1"
git push origin deploy-v1
```

Do not move the frozen tag `deploy-static-v1`. Existing callers of that tag keep the historic static workflow until they migrate. A caller-contract change uses a new tag, such as `deploy-v2`, and the application edits `workflowRef` when it is ready. `framework-check` does not report workflow tags. Until `deploy-v1` exists, a caller that must run the workflow uses `@main`.

The workflow runs only when called. An application sets no deploy settings. The workflow works everything out from the repository, the same way for every app:

| What | Rule |
| --- | --- |
| Name | The repository name. Letters, digits, and hyphens only, because it is also the subdomain. |
| Folder | `/all-apps/<app-name>/`. A `data/` folder inside it is kept between deploys. `.git`, `.github`, and `.env` files are never uploaded. |
| Address | `https://<app-name>.clain.au` (lower case). AppHub is also served at `https://clain.au`, `https://www.clain.au`, and `http://195.114.14.111`. |
| Package manager | `pnpm-lock.yaml` means pnpm, `yarn.lock` means yarn, otherwise npm. |
| Node.js | `.nvmrc` or `.node-version`, otherwise 22. |
| Build | The `build` script, when `package.json` has one. |
| Server app | `package.json` has a `start` script. The built repository is synced, `/etc/systemd/system/<app-name>.service` runs `npm start` with `PORT` set, and the app must listen on `PORT`. The port is chosen once and kept. |
| Static site | No `start` script. `out/`, `dist/`, or `build/` (the first with an `index.html`) is synced and served as files. |

The workflow installs and configures Caddy on the server. Each app gets `/etc/caddy/sites/<app-name>.caddy`, and `/etc/caddy/Caddyfile` imports them all. Caddy gets the HTTPS certificates itself. Subdomains work once the DNS record `*.clain.au` points to `195.114.14.111`, and the root domain works once `clain.au` does. A Caddy configuration that fails validation is rolled back and fails the run. The last step fails the run unless `https://<app-name>.clain.au` answers.

A server app that does not answer on its port within 30 seconds fails the run.

It refuses to deploy `Clain-Apps/App-Template` and `Clain-Apps/App-Framework`.

Host `195.114.14.111`, user `root`, path `/all-apps`, domain `clain.au`, and the home app `AppHub` are hard-coded in the shared workflow. The only organisation secret is `VPS_SSH_KEY` (the private key that can SSH as root). Grant it to application repositories. Do not introduce `FLOWVPS_*` names.

The caller below is what `framework deploy enable` writes for `workflowRef` `main`. The first line marks it as framework-managed. A caller without that line is left alone until `--approve-switch` archives it.

```yaml
# managed-by: @app-framework/dev-tools deploy
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  deploy:
    permissions:
      contents: read
    uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@main
    secrets:
      VPS_SSH_KEY: "${{ secrets.VPS_SSH_KEY }}"
```

Pass `VPS_SSH_KEY` by name. Do not use `secrets: inherit`. The caller and the called workflow both request `contents: read`.

To pin a release, set `workflowRef` to `deploy-v1` and run `framework deploy enable`. Existing static callers can keep `deploy-static.yml@deploy-static-v1` until they migrate; that tag is not moved.

## What App-Template adds

This is the integration contract for [Clain-Apps/App-Template](https://github.com/Clain-Apps/App-Template).

1. Commit the `framework.config.json` in "Select capabilities". Generated applications add `"workflowRef": "main"` and nothing else about deployment. Existing applications can start from the adoption file, without deploy.
2. Keep the landing page and the starter's own configuration values. Use the Clain-Apps organisation secret `VPS_SSH_KEY`.
3. After `@app-framework/dev-tools` is on the registry, add it as a dev dependency. `npm exec --yes --package=@app-framework/dev-tools -- framework adopt` does that for an existing application and updates the lockfile. Commit `framework.config.json`, `.cursor/rules/framework`, and `.cursor/framework-standards.json`. `pnpm framework:setup` applies that configuration again and does not edit dependency versions. Write the managed deploy caller with `framework deploy enable` in a separate change.
4. After `@app-framework/app-config` and `@app-framework/ui` are marked `available`, `framework adopt` installs them. Load UI from a client component as shown above. Call `loadPublicConfig` from browser code. Commit the lockfile.
5. Replace a copied deploy workflow with `framework deploy enable --dry-run`, then `--approve-switch` after reviewing the conflict report. Keep the managed caller. Link to `REUSABLE_PATTERNS_CATALOGUE.md` in this repository. Do not copy the catalogue or the workflow implementation.
6. Leave App-Template's own repository out of deployment. The shared workflow skips `Clain-Apps/App-Template`.

Generated applications inherit that caller and that config. They pin their own package versions afterward. A later commit in App-Framework does not edit them.

## Current blockers

- The three packages have no registry release. `scopeConfirmed` is false and `ownership` is `unconfirmed`. On 5 November 2026 this machine was not logged into npm. `GET https://registry.npmjs.org/-/org/app-framework` and `GET https://registry.npmjs.org/-/org/clain-apps` returned 404. `@app-framework/ui` and `@clain-apps/dev-tools` returned 404. An empty `npm org ls app-framework` from a logged-out machine is not ownership. Setup and adopt report the packages as unpublished. The publication checklist is in [`architecture.md`](architecture.md).
- The release workflow cannot open its version pull request until GitHub Actions is allowed to create pull requests. Run [41934391833](https://github.com/Clain-Apps/App-Framework/actions/runs/41934391833) failed with `GitHub Actions is not permitted to create or approve pull requests`. The workflow already requests `pull-requests: write`. Enable the checkbox under Settings → Actions → General → Workflow permissions, on the repository and on the organisation if the organisation overrides it.
- `deploy-v1` is not a git tag yet. `node scripts/verify-deploy-tag.mjs` prints the commands and does not create one. Do not move `deploy-static-v1`. Neither tag is created by editing the workflow file locally. GitHub can resolve a caller only after `.github/workflows/deploy.yml` is on the default branch.
- For a private repository, GitHub Actions access must allow repositories in `Clain-Apps` to call workflows from this repository. That setting is in the repository's Actions settings.
- The organisation secret `VPS_SSH_KEY` must exist and be granted to application repositories.
- Root must be able to write to `/all-apps`. Server apps install and start the unit with `systemctl`.
- DNS for `clain.au` and `*.clain.au` must point to `195.114.14.111`. The workflow cannot change DNS.
