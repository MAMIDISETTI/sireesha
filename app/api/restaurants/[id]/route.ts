import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, now } from "@/lib/db";
import { z } from "zod";

const schema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  whatsappNumber: z.string().optional().nullable(),
  voiceNumber: z.string().optional().nullable(),
  openingTime: z.string().optional().nullable(),
  closingTime: z.string().optional().nullable(),
  taxPercent: z.number().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.restaurantId !== params.id)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { restaurants } = await getCollections();
  const restaurant = await restaurants.findOne({ _id: params.id });
  return NextResponse.json({ restaurant });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN" || session.user.restaurantId !== params.id)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const data = schema.parse(await req.json());
  const { restaurants } = await getCollections();
  const restaurant = await restaurants.findOneAndUpdate(
    { _id: params.id },
    { $set: { ...data, updatedAt: now() } },
    { returnDocument: "after" }
  );
  return NextResponse.json({ restaurant });
}
