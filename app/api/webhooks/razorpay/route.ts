import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { getCollections, now } from "@/lib/db";
import { sendWhatsApp } from "@/lib/twilio";
import { emitOrderEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") || "";

  if (!verifyWebhookSignature(raw, sig)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  const type = event.event as string;
  const link = event.payload?.payment_link?.entity;
  const payment = event.payload?.payment?.entity;
  const { orders, customers } = await getCollections();

  if (type === "payment_link.paid" || type === "payment.captured") {
    const referenceId = link?.reference_id || payment?.notes?.order_id;
    const orderId = referenceId || payment?.order_id;
    if (!orderId) return NextResponse.json({ ok: true });

    const order = await orders.findOne({
      $or: [
        { _id: orderId },
        { paymentProviderId: link?.id },
      ],
    });
    if (!order) return NextResponse.json({ ok: true });

    const updated = await orders.findOneAndUpdate(
      { _id: order._id },
      {
        $set: {
          paymentStatus: "PAID",
          status: order.status === "PENDING" ? "CONFIRMED" : order.status,
          paymentRefId: payment?.id ?? null,
          updatedAt: now(),
        },
      },
      { returnDocument: "after" }
    );

    if (updated) emitOrderEvent(order.restaurantId, "order:paid", updated);

    if (order.customerId) {
      const customer = await customers.findOne({ _id: order.customerId });
      if (customer?.phone && !customer.optedOut) {
        sendWhatsApp(
          customer.phone,
          `Payment received for order #${order._id.slice(-6).toUpperCase()}. Sent to the kitchen!`
        ).catch(() => {});
      }
    }
  }

  if (type === "payment.failed") {
    const linkId = link?.id || event.payload?.payment?.entity?.notes?.payment_link_id;
    if (linkId) {
      await orders.updateMany(
        { paymentProviderId: linkId },
        { $set: { paymentStatus: "FAILED", updatedAt: now() } }
      );
    }
  }

  return NextResponse.json({ ok: true });
}
