import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCustomers } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR, formatRelativeTime } from "@/lib/utils";
import { ChannelPieChart } from "@/components/analytics/channel-pie";
import { HourlyOrdersChart } from "@/components/analytics/hourly-bar";
import { IndianRupee, ShoppingBag, TrendingUp, Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const restaurantId = session!.user.restaurantId;

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const { orders } = await getCollections();

  const [todayOrders, totalOrders, paidAgg, recentList, channelGroup, todayOrderTimes] =
    await Promise.all([
      orders.countDocuments({ restaurantId, createdAt: { $gte: startOfDay } }),
      orders.countDocuments({ restaurantId }),
      orders
        .aggregate<{ totalRevenue: number; aov: number }>([
          { $match: { restaurantId, createdAt: { $gte: startOfDay }, paymentStatus: "PAID" } },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: "$totalAmount" },
              aov: { $avg: "$totalAmount" },
            },
          },
        ])
        .toArray(),
      orders.find({ restaurantId }).sort({ createdAt: -1 }).limit(8).toArray(),
      orders
        .aggregate<{ name: string; value: number }>([
          { $match: { restaurantId, createdAt: { $gte: startOfDay } } },
          { $group: { _id: "$channel", value: { $sum: 1 } } },
          { $project: { _id: 0, name: "$_id", value: 1 } },
        ])
        .toArray(),
      orders.find({ restaurantId, createdAt: { $gte: startOfDay } }, { projection: { createdAt: 1 } }).toArray(),
    ]);

  const recentOrders = await attachCustomers(recentList);
  const todayRevenue = paidAgg[0]?.totalRevenue ?? 0;
  const aov = paidAgg[0]?.aov ?? 0;

  const hourCounts = new Array(24).fill(0);
  for (const o of todayOrderTimes) hourCounts[new Date(o.createdAt).getHours()] += 1;
  const hourData = hourCounts.map((orders, h) => ({ hour: `${h}:00`, orders }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Live overview of today&apos;s activity.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Today's Revenue" value={formatINR(todayRevenue)} icon={IndianRupee} accent="emerald" />
        <StatCard label="Today's Orders" value={todayOrders.toString()} icon={ShoppingBag} accent="primary" />
        <StatCard label="Avg Order Value" value={formatINR(aov)} icon={TrendingUp} accent="blue" />
        <StatCard label="Total Orders" value={totalOrders.toString()} icon={Users} accent="purple" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Orders by hour (today)</CardTitle></CardHeader>
          <CardContent><HourlyOrdersChart data={hourData} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Channel mix</CardTitle></CardHeader>
          <CardContent><ChannelPieChart data={channelGroup} /></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent orders</CardTitle></CardHeader>
        <CardContent>
          {recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet today.</p>
          ) : (
            <div className="divide-y">
              {recentOrders.map((o) => (
                <div key={o._id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium">{o.customer?.name || o.customer?.phone || "Walk-in"}</div>
                    <div className="text-xs text-muted-foreground">
                      {o.items.length} items · {o.channel} · {formatRelativeTime(o.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={statusVariant(o.status)}>{o.status}</Badge>
                    <span className="font-semibold">{formatINR(o.totalAmount)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const ACCENTS: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-600",
  primary: "bg-orange-100 text-orange-600",
  blue: "bg-blue-100 text-blue-600",
  purple: "bg-purple-100 text-purple-600",
};

function StatCard({ label, value, icon: Icon, accent }: any) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-6">
        <div className={`grid h-12 w-12 place-items-center rounded-lg ${ACCENTS[accent] ?? ACCENTS.primary}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <div className="text-sm text-muted-foreground">{label}</div>
          <div className="text-2xl font-bold">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function statusVariant(s: string): any {
  if (s === "PAID" || s === "DELIVERED" || s === "READY") return "success";
  if (s === "CANCELLED") return "destructive";
  if (s === "PREPARING" || s === "CONFIRMED") return "default";
  return "secondary";
}
