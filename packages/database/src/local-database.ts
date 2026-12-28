import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

// One server for every application on this computer, as on the deploy server, with a database each.
const container = "app-postgres";
const image = "postgres:16";
const port = 5433;
const secondsToStart = 60;

// The same name the deploy workflow gives the application's database.
export function nameDatabase(applicationName: string): string {
  return applicationName.toLowerCase().replaceAll(/[^a-z0-9]/g, "_");
}

export function startLocalDatabase(applicationDirectory: string): string {
  const databaseName = nameDatabase(path.basename(applicationDirectory));
  startServer();
  createDatabaseIfMissing();
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${databaseName}`;
  return `${rememberDatabaseUrl()}\nThe database is running: ${databaseName} on port ${port}.`;

  function startServer(): void {
    if (runDocker(["start", container]).status !== 0) {
      const created = runDocker([
        ...["run", "--detach", "--name", container, "--restart", "unless-stopped"],
        ...["--publish", `127.0.0.1:${port}:5432`, "--env", "POSTGRES_PASSWORD=postgres"],
        ...["--volume", `${container}:/var/lib/postgresql/data`, image],
      ]);
      if (created.status !== 0) {
        throw new Error(`Could not start Postgres. Is Docker running?\n${created.stderr}`);
      }
    }
    for (let second = 0; second < secondsToStart; second += 1) {
      // Over the network: while Postgres sets itself up it answers only inside the container.
      if (runDocker(["exec", container, "pg_isready", "--host", "127.0.0.1"]).status === 0) return;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
    throw new Error(`Postgres did not answer. Run: docker logs ${container}`);
  }

  function createDatabaseIfMissing(): void {
    const psql = ["exec", container, "psql", "--username", "postgres", "--tuples-only", "--command"];
    const found = runDocker([...psql, `SELECT 1 FROM pg_database WHERE datname = '${databaseName}'`]);
    if (found.stdout.trim() === "1") return;
    const created = runDocker([...psql, `CREATE DATABASE "${databaseName}"`]);
    if (created.status !== 0) throw new Error(`Could not create the database.\n${created.stderr}`);
  }

  // An address already in .env is the developer's own choice, so it is left alone.
  function rememberDatabaseUrl(): string {
    const file = path.join(applicationDirectory, ".env");
    const contents = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (/^DATABASE_URL=/m.test(contents)) return ".env already has a DATABASE_URL.";
    const newLine = contents === "" || contents.endsWith("\n") ? "" : "\n";
    appendFileSync(file, `${newLine}DATABASE_URL=${databaseUrl}\n`);
    return "Added DATABASE_URL to .env.";
  }

  function runDocker(dockerArguments: string[]): { status: number | null; stdout: string; stderr: string } {
    return spawnSync("docker", dockerArguments, { encoding: "utf8" });
  }
}
