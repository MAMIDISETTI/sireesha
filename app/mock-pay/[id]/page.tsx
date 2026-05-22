import { getCollections, now } from "@/lib/db";
import { emitOrderEvent } from "@/lib/events";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/utils";

export default async function MockPayPage({ params }: { params: { id: string } }) {
  const { orders, restaurants } = await getCollections();
  const order = await orders.findOne({ _id: params.id });
  if (!order) redirect("/");
  const restaurant = await restaurants.findOne({ _id: order.restaurantId });

  async function pay() {
    "use server";
    const { orders } = await getCollections();
    const updated = await orders.findOneAndUpdate(
      { _id: params.id },
      { $set: { paymentStatus: "PAID", status: "CONFIRMED", updatedAt: now() } },
      { returnDocument: "after" }
    );
    if (updated) emitOrderEvent(updated.restaurantId, "order:paid", updated);
    redirect(`/order/${order!.restaurantId}/track/${params.id}`);
  }

  return (
    <div className="min-h-screen grid place-items-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Mock Payment (Dev)</CardTitle>
          <p className="text-sm text-muted-foreground">
            This is a placeholder for Razorpay (set RAZORPAY_KEY_ID/SECRET to use the real flow).
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border p-3 text-sm">
            <div>Order: <span className="font-mono">#{order._id.slice(-6).toUpperCase()}</span></div>
            <div>Restaurant: {restaurant?.name}</div>
            <div>Items: {order.items.length}</div>
            <div className="mt-2 text-lg font-bold">Total: {formatINR(order.totalAmount)}</div>
          </div>
          <form action={pay}>
            <Button className="w-full" variant="success" type="submit">
              Pay {formatINR(order.totalAmount)}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
