import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const restaurantId = session.user.restaurantId;

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 7 * 86400_000);
  const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();

  const { orders } = await getCollections();
  const match = { restaurantId, createdAt: { $gte: from, $lte: to } };

  const [orderCount, paidAgg, channels, topItems] = await Promise.all([
    orders.countDocuments(match),
    orders.aggregate<{ totalRevenue: number; avgOrderValue: number; count: number }>([
      { $match: { ...match, paymentStatus: "PAID" } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$totalAmount" },
          avgOrderValue: { $avg: "$totalAmount" },
          count: { $sum: 1 },
        },
      },
    ]).toArray(),
    orders.aggregate<{ channel: string; count: number; revenue: number }>([
      { $match: match },
      {
        $group: {
          _id: "$channel",
          count: { $sum: 1 },
          revenue: { $sum: "$totalAmount" },
        },
      },
      { $project: { _id: 0, channel: "$_id", count: 1, revenue: 1 } },
    ]).toArray(),
    orders.aggregate<{ name: string; quantity: number }>([
      { $match: match },
      { $unwind: "$items" },
      { $group: { _id: "$items.name", quantity: { $sum: "$items.quantity" } } },
      { $sort: { quantity: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, name: "$_id", quantity: 1 } },
    ]).toArray(),
  ]);

  const paid = paidAgg[0] ?? { totalRevenue: 0, avgOrderValue: 0, count: 0 };

  return NextResponse.json({
    range: { from, to },
    totalOrders: orderCount,
    totalRevenue: paid.totalRevenue,
    avgOrderValue: paid.avgOrderValue,
    channels,
    topItems,
  });
}
