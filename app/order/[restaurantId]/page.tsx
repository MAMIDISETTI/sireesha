import { getCollections } from "@/lib/db";
import { notFound } from "next/navigation";
import { CustomerOrder } from "@/components/customer/customer-order";
import { recommend } from "@/lib/recommend";

export const dynamic = "force-dynamic";

export default async function CustomerOrderPage({ params }: { params: { restaurantId: string } }) {
  const { restaurants, categories, menuItems } = await getCollections();
  const restaurant = await restaurants.findOne({ _id: params.restaurantId });
  if (!restaurant || !restaurant.isActive) notFound();

  const [cats, items] = await Promise.all([
    categories.find({ restaurantId: restaurant._id }).sort({ sortOrder: 1 }).toArray(),
    menuItems
      .find({ restaurantId: restaurant._id, isAvailable: true })
      .sort({ name: 1 })
      .toArray(),
  ]);
  const recommendations = await recommend(restaurant._id);

  return (
    <CustomerOrder
      restaurant={{ id: restaurant._id, name: restaurant.name, taxPercent: restaurant.taxPercent }}
      categories={cats.map((c) => ({ id: c._id, name: c.name }))}
      menuItems={items.map((m) => ({
        id: m._id,
        name: m.name,
        description: m.description,
        price: m.price,
        isVeg: m.isVeg,
        categoryId: m.categoryId,
        imageUrl: m.imageUrl,
      }))}
      recommendations={recommendations}
    />
  );
}
