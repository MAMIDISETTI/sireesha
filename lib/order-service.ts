import { getCollections, newId, now } from "./db";
import type { Order, OrderChannel, OrderStatus, OrderItem } from "./types";
import { createPaymentLink } from "./razorpay";
import { emitOrderEvent } from "./events";

export interface CreateOrderInput {
  restaurantId: string;
  channel: OrderChannel;
  customerPhone?: string;
  customerName?: string;
  items: { menuItemId: string; quantity: number; customization?: string }[];
  specialInstructions?: string;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (!input.items?.length) throw new Error("Order must have at least one item");

  const { restaurants, customers, menuItems, orders } = await getCollections();

  const restaurant = await restaurants.findOne({ _id: input.restaurantId });
  if (!restaurant || !restaurant.isActive) throw new Error("Restaurant not available");

  const ids = input.items.map((i) => i.menuItemId);
  const menu = await menuItems.find({ _id: { $in: ids }, restaurantId: input.restaurantId }).toArray();
  const map = new Map(menu.map((m) => [m._id, m]));

  const orderItems: OrderItem[] = input.items.map((i) => {
    const mi = map.get(i.menuItemId);
    if (!mi) throw new Error(`Unknown menu item ${i.menuItemId}`);
    if (!mi.isAvailable) throw new Error(`${mi.name} is out of stock`);
    return {
      _id: newId(),
      menuItemId: mi._id,
      name: mi.name,
      quantity: i.quantity,
      customization: i.customization ?? null,
      price: mi.price,
    };
  });

  const subtotal = orderItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const taxAmount = Math.round(subtotal * (restaurant.taxPercent / 100));
  const totalAmount = subtotal + taxAmount;

  let customerId: string | null = null;
  if (input.customerPhone) {
    const ts = now();
    const result = await customers.findOneAndUpdate(
      { restaurantId: restaurant._id, phone: input.customerPhone },
      {
        $set: {
          ...(input.customerName ? { name: input.customerName } : {}),
          updatedAt: ts,
        },
        $setOnInsert: {
          _id: newId(),
          restaurantId: restaurant._id,
          phone: input.customerPhone,
          name: input.customerName ?? null,
          optedOut: false,
          createdAt: ts,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    customerId = result?._id ?? null;
  }

  const order: Order = {
    _id: newId(),
    restaurantId: restaurant._id,
    customerId,
    channel: input.channel,
    status: "PENDING",
    paymentStatus: "UNPAID",
    items: orderItems,
    totalAmount,
    taxAmount,
    paymentLink: null,
    paymentProviderId: null,
    paymentRefId: null,
    specialInstructions: input.specialInstructions ?? null,
    metadata: null,
    createdAt: now(),
    updatedAt: now(),
  };

  await orders.insertOne(order);

  // Payment link
  try {
    const link = await createPaymentLink({
      orderId: order._id,
      amountInPaise: Math.round(totalAmount * 100),
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      description: `${restaurant.name} order ${order._id.slice(-6).toUpperCase()}`,
    });
    await orders.updateOne(
      { _id: order._id },
      {
        $set: {
          paymentLink: link.short_url,
          paymentProviderId: link.id,
          paymentStatus: "PENDING",
          updatedAt: now(),
        },
      }
    );
    order.paymentLink = link.short_url;
    order.paymentProviderId = link.id;
    order.paymentStatus = "PENDING";
  } catch (err) {
    console.error("[order-service] payment link failed", err);
  }

  emitOrderEvent(restaurant._id, "order:new", order);
  return order;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  restaurantId: string
): Promise<Order> {
  const { orders } = await getCollections();
  const existing = await orders.findOne({ _id: orderId });
  if (!existing) throw new Error("Order not found");
  if (existing.restaurantId !== restaurantId) throw new Error("Forbidden");

  const updated = await orders.findOneAndUpdate(
    { _id: orderId },
    { $set: { status, updatedAt: now() } },
    { returnDocument: "after" }
  );
  if (!updated) throw new Error("Failed to update");

  emitOrderEvent(restaurantId, "order:update", updated);
  return updated;
}
