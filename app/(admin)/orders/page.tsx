import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCustomers } from "@/lib/db";
import { OrdersTable } from "@/components/orders/orders-table";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const session = await getServerSession(authOptions);
  const { orders } = await getCollections();
  const list = await orders
    .find({ restaurantId: session!.user.restaurantId })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  const withCustomers = await attachCustomers(list);

  const ui = withCustomers.map((o) => ({
    id: o._id,
    channel: o.channel,
    status: o.status,
    paymentStatus: o.paymentStatus,
    totalAmount: o.totalAmount,
    specialInstructions: o.specialInstructions,
    createdAt: o.createdAt.toISOString(),
    customer: o.customer
      ? { name: o.customer.name, phone: o.customer.phone }
      : null,
    items: o.items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      customization: i.customization,
    })),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Orders</h1>
        <p className="text-sm text-muted-foreground">Last 100 orders across all channels.</p>
      </div>
      <OrdersTable initial={ui as any} />
    </div>
  );
}
