"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatINR, formatRelativeTime } from "@/lib/utils";

interface Order {
  id: string;
  channel: string;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  specialInstructions: string | null;
  createdAt: string;
  customer: { name: string | null; phone: string } | null;
  items: { name: string; quantity: number; customization: string | null }[];
}

export function OrdersTable({ initial }: { initial: Order[] }) {
  const [orders, setOrders] = useState(initial);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const STATUSES = ["ALL", "PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERED", "CANCELLED"];

  const filtered = orders.filter((o) => {
    if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
    if (q) {
      const haystack = [o.id, o.customer?.name, o.customer?.phone, ...o.items.map((i) => i.name)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  async function setStatus(id: string, status: string) {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    await fetch(`/api/orders/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Input placeholder="Search by id, name, phone, item..." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <div className="flex flex-wrap gap-1">
          {STATUSES.map((s) => (
            <Button key={s} variant={statusFilter === s ? "default" : "outline"} size="sm" onClick={() => setStatusFilter(s)}>
              {s}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 && <p className="text-sm text-muted-foreground">No orders match.</p>}
        {filtered.map((o) => (
          <Card key={o.id}>
            <CardContent className="grid gap-3 p-4 md:grid-cols-12">
              <div className="md:col-span-3">
                <div className="font-mono text-xs text-muted-foreground">#{o.id.slice(-8).toUpperCase()}</div>
                <div className="font-medium">{o.customer?.name || o.customer?.phone || "Walk-in"}</div>
                {o.customer?.phone && <div className="text-xs text-muted-foreground">{o.customer.phone}</div>}
                <div className="mt-1 flex gap-1">
                  <Badge variant="outline">{o.channel}</Badge>
                  <Badge variant={statusVariant(o.status)}>{o.status}</Badge>
                  <Badge variant={paymentVariant(o.paymentStatus)}>{o.paymentStatus}</Badge>
                </div>
              </div>
              <div className="md:col-span-5">
                <ul className="text-sm">
                  {o.items.map((i, idx) => (
                    <li key={idx}>
                      {i.quantity}× {i.name}
                      {i.customization && <span className="text-muted-foreground"> — {i.customization}</span>}
                    </li>
                  ))}
                </ul>
                {o.specialInstructions && (
                  <p className="mt-1 rounded bg-amber-50 p-2 text-xs italic">Note: {o.specialInstructions}</p>
                )}
              </div>
              <div className="md:col-span-2 text-sm">
                <div className="font-semibold">{formatINR(o.totalAmount)}</div>
                <div className="text-xs text-muted-foreground">{formatRelativeTime(o.createdAt)}</div>
              </div>
              <div className="md:col-span-2">
                <select
                  className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                  value={o.status}
                  onChange={(e) => setStatus(o.id, e.target.value)}
                >
                  {["PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERED", "CANCELLED"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function statusVariant(s: string): any {
  if (s === "DELIVERED" || s === "READY") return "success";
  if (s === "CANCELLED") return "destructive";
  if (s === "PREPARING" || s === "CONFIRMED") return "default";
  return "secondary";
}
function paymentVariant(s: string): any {
  if (s === "PAID") return "success";
  if (s === "FAILED") return "destructive";
  if (s === "PENDING") return "warning";
  return "secondary";
}
