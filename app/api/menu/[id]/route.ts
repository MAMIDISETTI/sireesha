import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, now } from "@/lib/db";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  price: z.coerce.number().positive().optional(),
  categoryId: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
});

async function authorize(id: string) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") return null;
  const { menuItems } = await getCollections();
  const item = await menuItems.findOne({ _id: id });
  if (!item || item.restaurantId !== session.user.restaurantId) return null;
  return { session, item };
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(params.id);
  if (!auth) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json();
  const data = updateSchema.parse(body);

  const { menuItems } = await getCollections();
  const item = await menuItems.findOneAndUpdate(
    { _id: params.id },
    { $set: { ...data, updatedAt: now() } },
    { returnDocument: "after" }
  );
  return NextResponse.json({ item });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authorize(params.id);
  if (!auth) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { menuItems } = await getCollections();
  await menuItems.deleteOne({ _id: params.id });
  return NextResponse.json({ ok: true });
}
