import { afterEach, describe, expect, it, vi } from "vitest";
import { connectDatabase } from "../src/index.js";
import { nameDatabase } from "../src/local-database.js";

describe("the application's database", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete (globalThis as { appDatabaseClient?: unknown }).appDatabaseClient;
  });

  it("needs no database until it is used, so that an application can be built without one", () => {
    vi.stubEnv("DATABASE_URL", "");
    const createClient = vi.fn(() => ({}));
    const getDatabase = connectDatabase(createClient);
    expect(createClient).not.toHaveBeenCalled();
    expect(getDatabase).toThrow("DATABASE_URL is not set");
  });

  it("makes one client, even when the module that asks for it is loaded again", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@127.0.0.1:5432/sample");
    const createClient = vi.fn(() => ({}));
    const first = connectDatabase(createClient)();
    expect(connectDatabase(createClient)()).toBe(first);
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it("names a database after the application", () => {
    expect(nameDatabase("Gambit-Remake")).toBe("gambit_remake");
  });
});
