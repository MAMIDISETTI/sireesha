import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections } from "@/lib/db";
import { ReportsView } from "@/components/analytics/reports-view";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await getServerSession(authOptions);
  const restaurantId = session!.user.restaurantId;
  const from = new Date(Date.now() - 30 * 86400_000);
  const to = new Date();

  const { orders } = await getCollections();
  const match = { restaurantId, createdAt: { $gte: from, $lte: to } };

  const [paidAgg, channelAgg, topItems] = await Promise.all([
    orders
      .aggregate<{ totalRevenue: number; count: number; aov: number }>([
        { $match: { ...match, paymentStatus: "PAID" } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$totalAmount" },
            count: { $sum: 1 },
            aov: { $avg: "$totalAmount" },
          },
        },
      ])
      .toArray(),
    orders
      .aggregate<{ channel: string; count: number; revenue: number }>([
        { $match: match },
        {
          $group: {
            _id: "$channel",
            count: { $sum: 1 },
            revenue: { $sum: "$totalAmount" },
          },
        },
        { $project: { _id: 0, channel: "$_id", count: 1, revenue: 1 } },
      ])
      .toArray(),
    orders
      .aggregate<{ name: string; qty: number }>([
        { $match: match },
        { $unwind: "$items" },
        { $group: { _id: "$items.name", qty: { $sum: "$items.quantity" } } },
        { $sort: { qty: -1 } },
        { $limit: 10 },
        { $project: { _id: 0, name: "$_id", qty: 1 } },
      ])
      .toArray(),
  ]);

  const totals = paidAgg[0] ?? { totalRevenue: 0, count: 0, aov: 0 };

  return (
    <ReportsView
      initialFrom={from.toISOString().slice(0, 10)}
      initialTo={to.toISOString().slice(0, 10)}
      summary={{ totalRevenue: totals.totalRevenue, totalOrders: totals.count, aov: totals.aov }}
      channels={channelAgg}
      topItems={topItems}
    />
  );
}
