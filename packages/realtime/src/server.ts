import type { DefaultEventsMap, Server, Socket } from "socket.io";
import type { EventMap } from "./event-map.js";
import { getRealtimeStore, type ConnectionHandler } from "./store.js";

export type { EventMap } from "./event-map.js";

export type RealtimeServer<
  ClientEvents extends EventMap = EventMap,
  ServerEvents extends EventMap = EventMap,
  SocketData = unknown,
> = Server<ClientEvents, ServerEvents, DefaultEventsMap, SocketData>;

export type RealtimeSocket<
  ClientEvents extends EventMap = EventMap,
  ServerEvents extends EventMap = EventMap,
  SocketData = unknown,
> = Socket<ClientEvents, ServerEvents, DefaultEventsMap, SocketData>;

export type RealtimeConnectionHandler<
  ClientEvents extends EventMap = EventMap,
  ServerEvents extends EventMap = EventMap,
  SocketData = unknown,
> = (
  socket: RealtimeSocket<ClientEvents, ServerEvents, SocketData>,
  server: RealtimeServer<ClientEvents, ServerEvents, SocketData>,
) => void;

export function handleRealtimeConnections<
  ClientEvents extends EventMap,
  ServerEvents extends EventMap,
  SocketData = unknown,
>(handler: RealtimeConnectionHandler<ClientEvents, ServerEvents, SocketData>): void {
  getRealtimeStore().handleConnection = handler as unknown as ConnectionHandler;
}

export function getRealtimeServer<
  ClientEvents extends EventMap = EventMap,
  ServerEvents extends EventMap = EventMap,
  SocketData = unknown,
>(): RealtimeServer<ClientEvents, ServerEvents, SocketData> {
  const { server } = getRealtimeStore();
  if (server === undefined) {
    throw new Error(
      "The realtime server is not running. Start the application with realtime-server dev or realtime-server start.",
    );
  }
  return server as unknown as RealtimeServer<ClientEvents, ServerEvents, SocketData>;
}
