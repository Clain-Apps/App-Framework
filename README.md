# App-Framework

Shared packages, agent rules, and the deploy workflow for Clain-Apps applications. Solve a generic problem here once. Applications install the result. They do not copy it.

[App-Template](https://github.com/Clain-Apps/App-Template) is the Next.js starter. This repository does not contain a starter app.

## What an application uses

`framework.config.json` lists every implemented module as on or off.

| Module | What it does | How an app gets it |
| --- | --- | --- |
| `app-config` | Typed environment values | GitHub Release file |
| `ui` | Shared interface elements | GitHub Release file |
| `dev-tools` | `framework` CLI | GitHub Release file |
| `realtime` | Socket.IO on the same port as Next.js. Opt-in | GitHub Release file |
| `database` | PostgreSQL through Prisma: client, local server, migrations and backups. Opt-in | GitHub Release file |
| `deploy` | Shared deploy workflow | `workflowRef: "main"` |

Packages are published as GitHub Release files by `.github/workflows/packages.yml`. The npm registry is unused.

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/app-config-v0.1.0/app-framework-app-config-0.1.0.tgz
pnpm add -D https://github.com/Clain-Apps/App-Framework/releases/download/dev-tools-v0.2.0/app-framework-dev-tools-0.2.0.tgz
```

## Agent rules

Every application follows [`standards/agents/rules.md`](standards/agents/rules.md), synced into its `AGENTS.md` by `scripts/framework-sync.mjs`. See [how to publish a change](standards/agents/README.md). This is not a module to switch on: every application gets it.

## Deploy

Every application calls the same workflow and passes only `VPS_SSH_KEY`:

```yaml
uses: Clain-Apps/App-Framework/.github/workflows/deploy.yml@main
```

The workflow builds the app, copies it to `/all-apps/<repository-name>/`, and serves it at `https://<repository-name>.clain.au`. A `start` script means a server on `PORT`. No `start` script means a static site. `https://clain.au` redirects to `https://apphub.clain.au`.

## Develop

```bash
pnpm install
pnpm check
```

Read [`AGENTS.md`](AGENTS.md) before adding a module. The consumer contract is [`docs/consumer-contract.md`](docs/consumer-contract.md). The catalogue of possible future modules is [`REUSABLE_PATTERNS_CATALOGUE.md`](REUSABLE_PATTERNS_CATALOGUE.md). A catalogue row is not installable until it is in the manifest.
