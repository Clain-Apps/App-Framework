# @app-framework/database

The application's PostgreSQL database, through [Prisma](https://www.prisma.io/docs) 7. Use it for anything an application has to keep. The schema, the migrations and the queries belong to the application.

## Add it to an application

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/database-v0.1.0/app-framework-database-0.1.0.tgz @prisma/client@7
pnpm add -D prisma@7
```

Set `"database": true` in `framework.config.json`, and add `prisma generate` in front of the build script: `"build": "prisma generate && next build"`. With pnpm, allow the install scripts of `prisma` and `@prisma/engines`.

`prisma.config.ts`:

```ts
import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

if (existsSync(".env")) process.loadEnvFile();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Empty while building, which needs no database.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
```

`prisma/schema.prisma`, with the application's models after these two blocks:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}
```

Add `src/generated` to `.gitignore`. Then one server module gives the rest of the application its database:

```ts
import { connectDatabase } from "@app-framework/database";
import { PrismaClient } from "@/generated/prisma/client";

export const getDatabase = connectDatabase((adapter) => new PrismaClient({ adapter }));
```

## Develop

With Docker running:

```bash
pnpm app-database start
pnpm prisma migrate dev
pnpm prisma generate
```

The first command runs one Postgres server for all your applications on port 5433, creates this application's database, and adds `DATABASE_URL` to `.env`. The second turns a schema change into a migration: commit the files it writes in `prisma/migrations`. The third writes the client the code imports, so run it after installing and after every schema change.

## Deploy

The shared deploy workflow does the rest for any application that depends on this package:

- installs PostgreSQL on the server, reachable only from the server itself;
- gives the application its own database and login, and `DATABASE_URL`;
- backs up the database, then applies new migrations with `prisma migrate deploy`;
- backs up every night, keeping 14 days in `/var/backups/app-databases`.

**Those backups are on the same server as the database.** They undo a bad migration or a mistaken delete, not the loss of the server. Copy them somewhere else before keeping anything that matters.

To restore one, on the server:

```bash
runuser -u postgres -- pg_restore --clean --if-exists --dbname <database> < /var/backups/app-databases/<database>-<date>.dump
```
