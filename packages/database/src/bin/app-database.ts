#!/usr/bin/env node
import { startLocalDatabase } from "../local-database.js";

if (process.argv[2] !== "start") {
  console.error("Usage: app-database start");
  process.exit(1);
}

try {
  console.log(startLocalDatabase(process.cwd()));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not start the database.");
  process.exit(1);
}
