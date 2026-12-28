import { PrismaPg } from "@prisma/adapter-pg";

// Returns the function an application calls to reach its database. The client is made on first use,
// so that building the application does not need a database.
export function connectDatabase<Client>(createClient: (adapter: PrismaPg) => Client): () => Client {
  return function getDatabase(): Client {
    // Kept on globalThis because Next.js reloads modules in development, and each new client would
    // open its own connections until the database refused more.
    const shared = globalThis as typeof globalThis & { appDatabaseClient?: unknown };
    shared.appDatabaseClient ??= createClient(new PrismaPg({ connectionString: readDatabaseUrl() }));
    // Only this function writes the property, and an application has one database.
    return shared.appDatabaseClient as Client;
  };

  function readDatabaseUrl(): string {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is not set. In development, run: app-database start");
    }
    return databaseUrl;
  }
}
