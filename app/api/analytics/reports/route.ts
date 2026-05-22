import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCustomers } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "json";
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 30 * 86400_000);
  const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();

  const { orders } = await getCollections();
  const list = await orders
    .find({ restaurantId: session.user.restaurantId, createdAt: { $gte: from, $lte: to } })
    .sort({ createdAt: -1 })
    .toArray();
  const withCustomers = await attachCustomers(list);

  if (format === "csv") {
    const header = [
      "OrderID",
      "Date",
      "Channel",
      "Status",
      "PaymentStatus",
      "Customer",
      "Phone",
      "Items",
      "Total",
    ].join(",");
    const rows = withCustomers.map((o) =>
      [
        o._id,
        o.createdAt.toISOString(),
        o.channel,
        o.status,
        o.paymentStatus,
        csv(o.customer?.name ?? ""),
        o.customer?.phone ?? "",
        csv(o.items.map((i) => `${i.quantity}x ${i.name}`).join("; ")),
        o.totalAmount.toFixed(2),
      ].join(",")
    );
    const body = [header, ...rows].join("\n");
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="orders-${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  return NextResponse.json({ orders: withCustomers });
}

function csv(v: string) {
  return `"${v.replace(/"/g, '""')}"`;
}
