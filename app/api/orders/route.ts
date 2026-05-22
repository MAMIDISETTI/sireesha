import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCustomers } from "@/lib/db";
import { createOrder } from "@/lib/order-service";
import type { OrderStatus } from "@/lib/types";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const filter: Record<string, any> = { restaurantId: session.user.restaurantId };
  if (status) filter.status = status as OrderStatus;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  if (session.user.role === "CHEF") {
    filter.status = { $in: ["CONFIRMED", "PREPARING", "READY"] };
  }

  const { orders } = await getCollections();
  const list = await orders.find(filter).sort({ createdAt: -1 }).limit(200).toArray();
  const withCustomers = await attachCustomers(list);
  return NextResponse.json({ orders: withCustomers });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const order = await createOrder({
    restaurantId: body.restaurantId,
    channel: "WEB",
    customerPhone: body.customerPhone,
    customerName: body.customerName,
    items: body.items,
    specialInstructions: body.specialInstructions,
  });
  return NextResponse.json({ order: { ...order, id: order._id } });
}
