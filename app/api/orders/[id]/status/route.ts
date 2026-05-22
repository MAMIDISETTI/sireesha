import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/order-service";
import { sendWhatsApp } from "@/lib/twilio";
import { getCollections } from "@/lib/db";
import { z } from "zod";

const ALLOWED_FROM_CHEF: Record<string, string[]> = {
  CONFIRMED: ["PREPARING"],
  PREPARING: ["READY"],
  READY: ["DELIVERED"],
};

const schema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "PREPARING", "READY", "DELIVERED", "CANCELLED"]),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orders, customers } = await getCollections();
  const order = await orders.findOne({ _id: params.id });
  if (!order || order.restaurantId !== session.user.restaurantId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { status } = schema.parse(await req.json());

  if (session.user.role === "CHEF") {
    const allowed = ALLOWED_FROM_CHEF[order.status];
    if (!allowed?.includes(status)) {
      return NextResponse.json({ error: "Transition not allowed" }, { status: 400 });
    }
  }

  const updated = await updateOrderStatus(params.id, status, session.user.restaurantId);

  if (order.customerId) {
    const customer = await customers.findOne({ _id: order.customerId });
    if (customer?.phone && !customer.optedOut) {
      const msg = statusMessage(status, order._id);
      if (msg) sendWhatsApp(customer.phone, msg).catch(() => {});
    }
  }

  return NextResponse.json({ order: updated });
}

function statusMessage(status: string, orderId: string): string | null {
  const short = orderId.slice(-6).toUpperCase();
  switch (status) {
    case "CONFIRMED":
      return `Your order #${short} has been confirmed and sent to the kitchen.`;
    case "PREPARING":
      return `Chef is preparing your order #${short}. ETA ~15 min.`;
    case "READY":
      return `Your order #${short} is ready for pickup/delivery.`;
    case "DELIVERED":
      return `Your order #${short} is delivered. Enjoy your meal!`;
    case "CANCELLED":
      return `Your order #${short} was cancelled. Please contact us for help.`;
    default:
      return null;
  }
}
