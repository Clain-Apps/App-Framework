import type { Server, Socket } from "socket.io";

export type ConnectionHandler = (socket: Socket, server: Server) => void;

type RealtimeStore = {
  server?: Server;
  handleConnection?: ConnectionHandler;
};

const storeKey = Symbol.for("@app-framework/realtime");

// Next.js bundles application code separately from the realtime-server process, so module state would not be shared.
export function getRealtimeStore(): RealtimeStore {
  const globalStore = globalThis as unknown as Record<symbol, RealtimeStore | undefined>;
  globalStore[storeKey] ??= {};
  return globalStore[storeKey];
}
