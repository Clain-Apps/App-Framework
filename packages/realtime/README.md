# @app-framework/realtime

Live Socket.IO connections for a Next.js application, served by the same Node.js process and port as its pages.

Next.js 16 does not accept application WebSocket connections by itself. This package supplies the server process that does. The `realtime-server` command starts Next.js, attaches Socket.IO, and sends every other upgrade, including Next.js hot reload, back to Next.js. The application only writes its events and what happens when they arrive.

```bash
pnpm add https://github.com/Clain-Apps/App-Framework/releases/download/realtime-v0.1.0/app-framework-realtime-0.1.0.tgz
```

## Run the application with realtime-server

```json
{
  "scripts": {
    "dev": "realtime-server dev",
    "build": "next build",
    "start": "realtime-server start"
  }
}
```

`realtime-server start` listens on `PORT`, so the shared deploy workflow runs it unchanged. Plain `next dev` and `next start` still serve pages, but they have no realtime server.

## Define the events once

Write the events as type aliases in a file both sides import. Socket.IO checks every `emit` and `on` against them.

```ts
// src/lobby-events.ts
export type LobbyClientEvents = {
  join: (lobbyId: string) => void;
  chat: (message: string) => void;
};

export type LobbyServerEvents = {
  chat: (author: string, message: string) => void;
};
```

## Handle connections on the server

Register the handler from `instrumentation.ts`. Next.js compiles that file with the rest of the application and runs it once when the server starts. A later call replaces the earlier handler, so a reload in development does not register it twice.

```ts
// src/instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { handleRealtimeConnections } = await import("@app-framework/realtime/server");
    const { handleLobbyConnection } = await import("@/lobby-connection");
    handleRealtimeConnections(handleLobbyConnection);
  }
}
```

```ts
// src/lobby-connection.ts
import type { RealtimeConnectionHandler } from "@app-framework/realtime/server";
import type { LobbyClientEvents, LobbyServerEvents } from "@/lobby-events";

export const handleLobbyConnection: RealtimeConnectionHandler<LobbyClientEvents, LobbyServerEvents> = (
  socket,
  server,
) => {
  const playerName = String(socket.handshake.auth.playerName ?? "");
  if (playerName === "") {
    socket.disconnect(true);
    return;
  }

  socket.on("join", (lobbyId) => {
    void socket.join(lobbyId);
  });
  socket.on("chat", (message) => {
    for (const lobbyId of socket.rooms) server.to(lobbyId).emit("chat", playerName, message);
  });
};
```

Rooms, broadcasting, and handshake data are Socket.IO features. See the Socket.IO server documentation for the rest of the socket and server API.

A route handler or server action can broadcast with `getRealtimeServer()`. It throws when the application was not started with `realtime-server`.

```ts
import { getRealtimeServer } from "@app-framework/realtime/server";
import type { LobbyClientEvents, LobbyServerEvents } from "@/lobby-events";

getRealtimeServer<LobbyClientEvents, LobbyServerEvents>().to(lobbyId).emit("chat", "Host", "The game is starting");
```

## Connect from the browser

`connectRealtime` connects to the page's own origin. Socket.IO reconnects automatically. Call it from a client component and disconnect when the component unmounts.

```tsx
"use client";

import { useEffect } from "react";
import { connectRealtime } from "@app-framework/realtime/client";
import type { LobbyClientEvents, LobbyServerEvents } from "@/lobby-events";

export function LobbyChat({ lobbyId, playerName }: { lobbyId: string; playerName: string }) {
  useEffect(() => {
    const socket = connectRealtime<LobbyServerEvents, LobbyClientEvents>({ auth: { playerName } });
    socket.emit("join", lobbyId);
    socket.on("chat", (author, message) => console.log(author, message));
    return () => {
      socket.disconnect();
    };
  }, [lobbyId, playerName]);

  return null;
}
```

## Limits

- The application must be a server app with a `start` script. A static export has no server to hold connections.
- Rooms and connection state live in one Node.js process. Running more than one process for the same application needs a Socket.IO adapter, which this package does not configure.
- Product events, rooms, permissions, and game or business rules stay in the application.

This package does not depend on the other framework packages. Applications install the GitHub Release file. They do not copy this source tree.
