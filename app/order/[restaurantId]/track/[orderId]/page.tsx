import { getCollections } from "@/lib/db";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR, formatRelativeTime } from "@/lib/utils";
import { OrderTracker } from "@/components/customer/order-tracker";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: { restaurantId: string; orderId: string } }) {
  const { orders, restaurants } = await getCollections();
  const order = await orders.findOne({ _id: params.orderId });
  if (!order || order.restaurantId !== params.restaurantId) notFound();
  const restaurant = await restaurants.findOne({ _id: order.restaurantId });
  if (!restaurant) notFound();

  return (
    <div className="min-h-screen bg-muted/30 p-4">
      <div className="mx-auto max-w-md space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Order #{order._id.slice(-6).toUpperCase()}</CardTitle>
            <p className="text-sm text-muted-foreground">{restaurant.name}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge>{order.status}</Badge>
              <Badge variant={order.paymentStatus === "PAID" ? "success" : "secondary"}>{order.paymentStatus}</Badge>
            </div>
            <OrderTracker orderId={order._id} initialStatus={order.status} restaurantId={order.restaurantId} />
            <div className="border-t pt-3 text-sm">
              {order.items.map((i) => (
                <div key={i._id} className="flex justify-between">
                  <span>{i.quantity}× {i.name}</span>
                  <span>{formatINR(i.price * i.quantity)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between font-bold border-t pt-2">
                <span>Total</span>
                <span>{formatINR(order.totalAmount)}</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Placed {formatRelativeTime(order.createdAt)}</p>
            {order.paymentLink && order.paymentStatus !== "PAID" && (
              <a className="block rounded-md bg-primary p-3 text-center text-sm font-medium text-primary-foreground"
                 href={order.paymentLink}>Complete Payment</a>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
