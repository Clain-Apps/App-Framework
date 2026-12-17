import type { Server as HttpServer, IncomingMessage } from "node:http";
import { Server } from "socket.io";
import { getRealtimeStore } from "./store.js";

export function attachRealtime(httpServer: HttpServer): Server {
  // Upgrades on other paths belong to Next.js. By default Socket.IO destroys them after one second.
  const server = new Server(httpServer, { destroyUpgrade: false });

  server.on("connection", (socket) => {
    const { handleConnection } = getRealtimeStore();
    if (handleConnection === undefined) {
      console.warn("A realtime connection arrived before handleRealtimeConnections was called. It was closed.");
      socket.disconnect(true);
      return;
    }
    handleConnection(socket, server);
  });

  getRealtimeStore().server = server;
  return server;
}

export function isRealtimeRequest(request: IncomingMessage, server: Server): boolean {
  return request.url?.startsWith(`${server.path()}/`) ?? false;
}
