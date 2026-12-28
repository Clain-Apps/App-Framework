# Consumer contract

How an application uses App-Framework.

## framework.config.json

List every implemented module as on or off:

```json
{
  "capabilities": {
    "app-config": true,
    "database": false,
    "deploy": true,
    "dev-tools": false,
    "realtime": false,
    "ui": true
  },
  "workflowRef": "main"
}
```

`framework modules` prints the same list with the current on/off state. A missing module in App-Framework is not selectable. Catalogue ideas such as payments stay unavailable until they have an implementation here.

## Packages

Install a selected package from its GitHub Release file:

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/app-config-v0.1.0/app-framework-app-config-0.1.0.tgz
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/ui-v0.2.0/app-framework-ui-0.2.0.tgz
pnpm add -D https://github.com/Clain-Apps/App-Framework/releases/download/dev-tools-v0.2.0/app-framework-dev-tools-0.2.0.tgz
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/realtime-v0.1.0/app-framework-realtime-0.1.0.tgz
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/database-v0.1.0/app-framework-database-0.1.0.tgz @prisma/client@7
```

`realtime` also changes the `dev` and `start` scripts to `realtime-server dev` and `realtime-server start`. Its README shows the rest of the integration. `database` also needs `prisma` and a few files, listed in its README.

A published release is never replaced. Bump the package version to publish a change.

## CLI

```bash
pnpm framework doctor
pnpm framework modules
pnpm framework adopt
pnpm framework add ui
pnpm framework upgrade
pnpm framework deploy enable
```

`framework doctor` reports whether the selected modules are installed and current. `framework adopt` installs selected packages. `framework deploy enable` writes the caller. Adopt does not write the caller. `pnpm framework:setup` applies the current `framework.config.json`.

## Shared agent rules

`node scripts/framework-sync.mjs` copies the shared rules into `AGENTS.md` and records the version in `framework.lock.json`. Agents run it at the start of a session. A safe update is applied and reported; a breaking one waits for the owner.

## Application deployment

Callers reference the shared workflow and pass only `VPS_SSH_KEY`:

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

| What | Rule |
| --- | --- |
| Name | The repository name, also the subdomain |
| Folder | `/all-apps/<app-name>/` |
| Address | `https://<app-name>.clain.au` |
| Home | `https://clain.au` redirects to `https://apphub.clain.au` |
| Server app | `package.json` has a `start` script and must listen on `PORT` |
| Static site | No `start` script. Serve `out/`, `dist/`, or `build/` |
| Database | A server app that depends on `@app-framework/database` gets its own PostgreSQL database, `DATABASE_URL`, migrations and nightly backups |

The application must be public while `VPS_SSH_KEY` is limited to public repositories. The shared workflow skips App-Framework. App-Template deploys like any other application so AppHub can open the starter demo.
