import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, newId, now } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { categories } = await getCollections();
  const list = await categories
    .find({ restaurantId: session.user.restaurantId })
    .sort({ sortOrder: 1 })
    .toArray();
  return NextResponse.json({ categories: list });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { name, sortOrder } = await req.json();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const { categories } = await getCollections();
  const restaurantId = session.user.restaurantId;
  await categories.updateOne(
    { restaurantId, name },
    {
      $set: { sortOrder: sortOrder ?? 0 },
      $setOnInsert: { _id: newId(), restaurantId, name, createdAt: now() },
    },
    { upsert: true }
  );
  const category = await categories.findOne({ restaurantId, name });
  return NextResponse.json({ category });
}
