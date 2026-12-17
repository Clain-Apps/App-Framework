import { EventEmitter } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { attachRealtime, isRealtimeRequest } from "./attach.js";

type NextApp = {
  prepare(): Promise<void>;
  getRequestHandler(): (request: IncomingMessage, response: ServerResponse) => Promise<void>;
};

type CreateNextApp = (options: { dev: boolean; port: number; httpServer: EventEmitter }) => NextApp;

export type StartOptions = {
  dev: boolean;
  port: number;
};

export async function startRealtimeServer({ dev, port }: StartOptions): Promise<void> {
  process.env.NODE_ENV ??= dev ? "development" : "production";
  const createNextApp = createRequire(import.meta.url)("next") as CreateNextApp;

  // Next.js listens for upgrades on httpServer. A separate emitter keeps Socket.IO upgrades away from it.
  const nextUpgrades = new EventEmitter();
  const app = createNextApp({ dev, port, httpServer: nextUpgrades });
  await app.prepare();
  const handleRequest = app.getRequestHandler();

  const httpServer = createServer((request, response) => {
    void handleRequest(request, response);
  });
  const realtimeServer = attachRealtime(httpServer);
  httpServer.on("upgrade", (request, socket, head) => {
    if (!isRealtimeRequest(request, realtimeServer)) nextUpgrades.emit("upgrade", request, socket, head);
  });

  await new Promise<void>((resolve) => httpServer.listen(port, resolve));
  console.log(`> Ready on http://localhost:${port} (${dev ? "development" : "production"})`);
}
