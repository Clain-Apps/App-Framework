import { io, type ManagerOptions, type Socket, type SocketOptions } from "socket.io-client";
import type { EventMap } from "./event-map.js";

export type { EventMap } from "./event-map.js";

export type RealtimeClientSocket<
  ServerEvents extends EventMap = EventMap,
  ClientEvents extends EventMap = EventMap,
> = Socket<ServerEvents, ClientEvents>;

export function connectRealtime<ServerEvents extends EventMap = EventMap, ClientEvents extends EventMap = EventMap>(
  options?: Partial<ManagerOptions & SocketOptions>,
): RealtimeClientSocket<ServerEvents, ClientEvents> {
  return io(options);
}
