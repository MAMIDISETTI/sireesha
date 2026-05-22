// Standalone Socket.io server that broadcasts order events to subscribed clients
// (kitchen dashboards). Listens on Redis pub/sub channel `restaurant:<id>` and
// re-emits to room `restaurant:<id>`.
//
// Run with: npm run socket (port: SOCKET_PORT, default 3001)

import "dotenv/config";
import http from "http";
import { Server } from "socket.io";
import Redis from "ioredis";

const PORT = Number(process.env.SOCKET_PORT || 3001);
const REDIS_URL = process.env.REDIS_URL;

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(200);
  res.end("Socket.io server running");
});

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

io.on("connection", (socket) => {
  console.log(`[socket] connected ${socket.id}`);
  socket.on("subscribe", ({ restaurantId }: { restaurantId: string }) => {
    if (!restaurantId) return;
    socket.join(`restaurant:${restaurantId}`);
    console.log(`[socket] ${socket.id} subscribed to ${restaurantId}`);
  });
  socket.on("disconnect", () => {
    console.log(`[socket] disconnected ${socket.id}`);
  });
});

if (REDIS_URL) {
  const sub = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  sub.psubscribe("restaurant:*", (err) => {
    if (err) console.error("[socket] psubscribe error", err);
    else console.log("[socket] subscribed to restaurant:* events");
  });
  sub.on("pmessage", (_pattern, channel, message) => {
    try {
      const data = JSON.parse(message);
      io.to(channel).emit(data.event, data.payload);
    } catch (e) {
      console.error("[socket] bad message", e);
    }
  });
} else {
  console.warn("[socket] REDIS_URL not set — no cross-process events will be broadcast");
}

server.listen(PORT, () => {
  console.log(`Socket.io server listening on :${PORT}`);
});
