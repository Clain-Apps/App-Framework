# Architecture

Each package has one responsibility and one public entry.

| Package | Responsibility |
| --- | --- |
| `@app-framework/ui` | Shared interface elements and styles |
| `@app-framework/app-config` | Typed environment values |
| `@app-framework/dev-tools` | The `framework` CLI |
| `@app-framework/database` | The application's PostgreSQL database, through Prisma |
| `@app-framework/realtime` | Socket.IO connections on the same process and port as Next.js |

The packages do not depend on each other.

Shared agent rules live in `standards/agents`. Each application pulls them with `scripts/framework-sync.mjs`.

The deploy workflow is `.github/workflows/deploy.yml`. Applications call it. They do not copy it.

The Packages workflow attaches each new package version to a GitHub Release. Applications install that file. The npm registry is unused while `framework.scope.json` has `scopeConfirmed` false.

## What does not belong here

- A starter application or landing page
- A feature used by only one application
- A private deploy pipeline
