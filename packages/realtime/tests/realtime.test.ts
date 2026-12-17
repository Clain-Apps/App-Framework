import { createServer, request, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connectClient, type Socket as ClientSocket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachRealtime, isRealtimeRequest } from "../src/attach.js";
import { getRealtimeServer, handleRealtimeConnections } from "../src/server.js";

type ClientEvents = { join: (room: string) => void };
type ServerEvents = { joined: (room: string) => void; announcement: (message: string) => void };

let httpServer: HttpServer;
let clients: ClientSocket[] = [];

beforeEach(async () => {
  delete (globalThis as unknown as Record<symbol, unknown>)[Symbol.for("@app-framework/realtime")];
  httpServer = createServer();
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
});

afterEach(async () => {
  for (const client of clients) client.disconnect();
  clients = [];
  await new Promise<void>((resolve) => {
    httpServer.closeAllConnections();
    httpServer.close(() => resolve());
  });
});

function serverUrl(): string {
  return `http://localhost:${(httpServer.address() as AddressInfo).port}`;
}

function connect(): ClientSocket<ServerEvents, ClientEvents> {
  const client: ClientSocket<ServerEvents, ClientEvents> = connectClient(serverUrl(), { transports: ["websocket"] });
  clients.push(client);
  return client;
}

describe("realtime server", () => {
  it("reports that it is not running before it is attached", () => {
    expect(() => getRealtimeServer()).toThrow(/realtime-server dev or realtime-server start/);
  });

  it("passes connections to the registered handler and broadcasts to a room", async () => {
    handleRealtimeConnections<ClientEvents, ServerEvents>((socket) => {
      socket.on("join", (room) => {
        void socket.join(room);
        socket.emit("joined", room);
      });
    });
    attachRealtime(httpServer);

    const member = connect();
    const outsider = connect();
    const outsiderMessages: string[] = [];
    outsider.on("announcement", (message) => outsiderMessages.push(message));

    await new Promise<void>((resolve) => {
      member.on("joined", () => resolve());
      member.emit("join", "lobby-1");
    });
    const received = new Promise<string>((resolve) => member.on("announcement", resolve));
    getRealtimeServer<ClientEvents, ServerEvents>().to("lobby-1").emit("announcement", "fight starts");

    expect(await received).toBe("fight starts");
    expect(outsiderMessages).toEqual([]);
  });

  it("uses the most recent handler", async () => {
    handleRealtimeConnections<ClientEvents, ServerEvents>((socket) => socket.emit("announcement", "first"));
    handleRealtimeConnections<ClientEvents, ServerEvents>((socket) => socket.emit("announcement", "second"));
    attachRealtime(httpServer);

    const message = await new Promise<string>((resolve) => connect().on("announcement", resolve));
    expect(message).toBe("second");
  });

  it("closes a connection that arrives before a handler is registered", async () => {
    attachRealtime(httpServer);
    const reason = await new Promise<string>((resolve) => connect().on("disconnect", resolve));
    expect(reason).toBe("io server disconnect");
  });

  it("leaves upgrades on other paths open for Next.js", async () => {
    const server = attachRealtime(httpServer);
    httpServer.on("upgrade", (incoming, socket) => {
      if (isRealtimeRequest(incoming, server)) return;
      setTimeout(() => {
        socket.end("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n");
      }, 1500);
    });

    const status = await new Promise<number | undefined>((resolve, reject) => {
      const upgrade = request(`${serverUrl()}/_next/hmr`, {
        headers: { Connection: "Upgrade", Upgrade: "websocket" },
      });
      upgrade.on("upgrade", (response, socket) => {
        socket.destroy();
        resolve(response.statusCode);
      });
      upgrade.on("error", reject);
      upgrade.end();
    });
    expect(status).toBe(101);
  });
});
