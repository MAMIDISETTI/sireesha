import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCustomers } from "@/lib/db";
import { KitchenBoard } from "@/components/kitchen/kitchen-board";

export const dynamic = "force-dynamic";

export default async function KitchenPage() {
  const session = await getServerSession(authOptions);
  const restaurantId = session!.user.restaurantId;

  const { orders } = await getCollections();
  const list = await orders
    .find({ restaurantId, status: { $in: ["CONFIRMED", "PREPARING", "READY"] } })
    .sort({ createdAt: 1 })
    .toArray();
  const withCustomers = await attachCustomers(list);

  const ui = withCustomers.map((o) => ({
    id: o._id,
    status: o.status,
    channel: o.channel,
    createdAt: o.createdAt.toISOString(),
    specialInstructions: o.specialInstructions,
    items: o.items.map((i) => ({
      id: i._id,
      name: i.name,
      quantity: i.quantity,
      customization: i.customization,
    })),
    customer: o.customer ? { name: o.customer.name, phone: o.customer.phone } : null,
  }));

  return <KitchenBoard initialOrders={ui as any} restaurantId={restaurantId} />;
}
