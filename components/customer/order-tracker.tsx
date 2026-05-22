"use client";

import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

const STAGES = ["CONFIRMED", "PREPARING", "READY", "DELIVERED"] as const;

export function OrderTracker({
  orderId,
  initialStatus,
  restaurantId,
}: {
  orderId: string;
  initialStatus: string;
  restaurantId: string;
}) {
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || `http://localhost:${process.env.NEXT_PUBLIC_SOCKET_PORT || 3001}`;
    let socket: Socket | null = null;
    try {
      socket = io(url, { transports: ["websocket"] });
      socket.emit("subscribe", { restaurantId });
      const handler = (order: any) => {
        if (order?.id === orderId) setStatus(order.status);
      };
      socket.on("order:update", handler);
      socket.on("order:paid", handler);
    } catch (e) {
      // ignore; tracker will still show initial state
    }
    // Poll as a fallback
    const poll = setInterval(async () => {
      try {
        const r = await fetch(`/api/orders/${orderId}/public`, { cache: "no-store" });
        if (r.ok) {
          const { order } = await r.json();
          if (order?.status) setStatus(order.status);
        }
      } catch {}
    }, 10_000);
    return () => {
      socket?.disconnect();
      clearInterval(poll);
    };
  }, [orderId, restaurantId]);

  const currentIdx = STAGES.indexOf(status as any);

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs text-muted-foreground">
        {STAGES.map((s) => <span key={s}>{s}</span>)}
      </div>
      <div className="grid grid-cols-4 gap-1">
        {STAGES.map((_, i) => (
          <div key={i} className={`h-2 rounded-full ${i <= currentIdx ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>
    </div>
  );
}
