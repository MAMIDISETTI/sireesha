import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, newId, now, attachCategories } from "@/lib/db";
import { z } from "zod";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().optional(),
  price: z.coerce.number().positive(),
  categoryId: z.string().optional().nullable(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { menuItems } = await getCollections();
  const list = await menuItems
    .find({ restaurantId: session.user.restaurantId })
    .sort({ name: 1 })
    .toArray();
  const items = await attachCategories(list);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const data = createSchema.parse(body);

  const { menuItems } = await getCollections();
  const item = {
    _id: newId(),
    restaurantId: session.user.restaurantId,
    name: data.name,
    description: data.description ?? null,
    price: data.price,
    categoryId: data.categoryId || null,
    imageUrl: data.imageUrl || null,
    isVeg: data.isVeg ?? true,
    isAvailable: data.isAvailable ?? true,
    createdAt: now(),
    updatedAt: now(),
  };
  await menuItems.insertOne(item);
  return NextResponse.json({ item }, { status: 201 });
}
