"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";
import { Clock, Volume2, VolumeX } from "lucide-react";

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  customization: string | null;
}
interface Order {
  id: string;
  status: string;
  channel: string;
  createdAt: string;
  specialInstructions: string | null;
  items: OrderItem[];
  customer: { name: string | null; phone: string } | null;
}

const NEXT_STATUS: Record<string, string | null> = {
  CONFIRMED: "PREPARING",
  PREPARING: "READY",
  READY: "DELIVERED",
};

const NEXT_LABEL: Record<string, string> = {
  CONFIRMED: "Start Preparing",
  PREPARING: "Mark Ready",
  READY: "Mark Delivered",
};

export function KitchenBoard({ initialOrders, restaurantId }: { initialOrders: Order[]; restaurantId: string }) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [filter, setFilter] = useState<string>("ALL");
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || `http://localhost:${process.env.NEXT_PUBLIC_SOCKET_PORT || 3001}`;
    const socket = io(url, { transports: ["websocket"], autoConnect: true });
    socketRef.current = socket;

    socket.emit("subscribe", { restaurantId });

    socket.on("order:new", (order: Order) => {
      if (["CONFIRMED", "PREPARING", "READY"].includes(order.status)) {
        setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
        if (!muted) audioRef.current?.play().catch(() => {});
      }
    });
    socket.on("order:paid", (order: Order) => {
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === order.id);
        if (exists) return prev.map((o) => (o.id === order.id ? { ...o, ...order } : o));
        if (["CONFIRMED", "PREPARING", "READY"].includes(order.status)) {
          if (!muted) audioRef.current?.play().catch(() => {});
          return [order, ...prev];
        }
        return prev;
      });
    });
    socket.on("order:update", (order: Order) => {
      setOrders((prev) => {
        if (!["CONFIRMED", "PREPARING", "READY"].includes(order.status)) {
          return prev.filter((o) => o.id !== order.id);
        }
        return prev.map((o) => (o.id === order.id ? { ...o, ...order } : o));
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [restaurantId, muted]);

  async function advance(order: Order) {
    const next = NEXT_STATUS[order.status];
    if (!next) return;

    // Optimistic update
    if (next === "DELIVERED") {
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
    } else {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: next } : o)));
    }

    const res = await fetch(`/api/orders/${order.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      // Revert on failure
      setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
    }
  }

  const visible = useMemo(
    () => (filter === "ALL" ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter]
  );

  return (
    <div className="space-y-4">
      <audio ref={audioRef} src="/notify.mp3" preload="auto" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {["ALL", "CONFIRMED", "PREPARING", "READY"].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={filter === s ? "default" : "outline"}
              onClick={() => setFilter(s)}
            >
              {s} {s !== "ALL" && `(${orders.filter((o) => o.status === s).length})`}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setMuted((m) => !m)} className="text-slate-200">
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span className="ml-1.5">{muted ? "Muted" : "Sound on"}</span>
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="grid place-items-center rounded-lg border border-dashed border-slate-700 p-16 text-slate-400">
          <div className="text-center">
            <div className="text-3xl">🍽️</div>
            <div className="mt-2 text-sm">All caught up. Waiting for new orders…</div>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((o) => (
            <KitchenCard key={o.id} order={o} onAdvance={advance} />
          ))}
        </div>
      )}
    </div>
  );
}

function KitchenCard({ order, onAdvance }: { order: Order; onAdvance: (o: Order) => void }) {
  const accent =
    order.status === "READY" ? "border-emerald-500" :
    order.status === "PREPARING" ? "border-amber-500" :
    "border-orange-500";

  return (
    <Card className={`border-l-4 bg-slate-900 text-slate-100 ${accent}`}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-mono text-xs text-slate-400">#{order.id.slice(-6).toUpperCase()}</div>
            <div className="font-semibold">{order.customer?.name || order.customer?.phone || "Walk-in"}</div>
          </div>
          <div className="text-right">
            <Badge variant="outline" className="border-slate-600 text-slate-200">{order.channel}</Badge>
            <div className="mt-1 flex items-center gap-1 text-xs text-slate-400">
              <Clock className="h-3 w-3" /> {formatRelativeTime(order.createdAt)}
            </div>
          </div>
        </div>

        <ul className="space-y-1 rounded-md bg-slate-800/60 p-3 text-sm">
          {order.items.map((i) => (
            <li key={i.id}>
              <span className="font-bold text-orange-300">{i.quantity}×</span> {i.name}
              {i.customization && (
                <div className="ml-6 text-xs italic text-amber-300">→ {i.customization}</div>
              )}
            </li>
          ))}
        </ul>

        {order.specialInstructions && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs italic">
            Note: {order.specialInstructions}
          </div>
        )}

        {NEXT_STATUS[order.status] && (
          <Button className="w-full" variant="success" onClick={() => onAdvance(order)}>
            {NEXT_LABEL[order.status]} →
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
