import { NextRequest, NextResponse } from "next/server";
import { getCollections } from "@/lib/db";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { orders } = await getCollections();
  const order = await orders.findOne(
    { _id: params.id },
    {
      projection: {
        _id: 1,
        status: 1,
        paymentStatus: 1,
        totalAmount: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    }
  );
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ order: { ...order, id: order._id } });
}
