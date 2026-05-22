// Lightweight pub/sub bridge between Next.js API routes and the Socket.io server.
// Uses Redis pub/sub when available; otherwise falls back to log-only.
//
// Order documents are normalized to expose `id` (alongside `_id`) and item.id
// so the existing client components don't need to know about the Mongo
// convention.

import Redis from "ioredis";
import type { Order } from "./types";

let publisher: Redis | null = null;
function getPublisher(): Redis | null {
  if (publisher) return publisher;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  publisher = new Redis(url, { maxRetriesPerRequest: null, enableReadyCheck: false });
  publisher.on("error", (e) => console.error("[events:pub] error", e.message));
  return publisher;
}

function normalizeOrder(o: Order): any {
  return {
    ...o,
    id: o._id,
    items: (o.items ?? []).map((i) => ({ ...i, id: i._id })),
  };
}

export function emitOrderEvent(restaurantId: string, event: string, payload: unknown) {
  const normalized =
    payload && typeof payload === "object" && "_id" in (payload as any) && "items" in (payload as any)
      ? normalizeOrder(payload as Order)
      : payload;

  const pub = getPublisher();
  const data = JSON.stringify({ event, restaurantId, payload: normalized, ts: Date.now() });
  if (pub) {
    pub.publish(`restaurant:${restaurantId}`, data).catch(() => {});
  }
  if (process.env.NODE_ENV !== "production") {
    console.log(`[event] ${event} for ${restaurantId}`);
  }
}
