#!/usr/bin/env node
import { startRealtimeServer } from "../start.js";

const mode = process.argv[2];
if (mode !== "dev" && mode !== "start") {
  console.error("Usage: realtime-server dev | realtime-server start");
  process.exit(1);
}

await startRealtimeServer({ dev: mode === "dev", port: Number(process.env.PORT ?? 3000) });
