import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections, attachCategories } from "@/lib/db";
import { MenuManager } from "@/components/menu/menu-manager";

export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const session = await getServerSession(authOptions);
  const restaurantId = session!.user.restaurantId;

  const { menuItems, categories } = await getCollections();
  const [rawItems, cats] = await Promise.all([
    menuItems.find({ restaurantId }).sort({ name: 1 }).toArray(),
    categories.find({ restaurantId }).sort({ sortOrder: 1 }).toArray(),
  ]);
  const items = await attachCategories(rawItems);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Menu</h1>
        <p className="text-sm text-muted-foreground">Add, edit, toggle availability of items.</p>
      </div>
      <MenuManager
        initialItems={items.map((i) => ({
          id: i._id,
          name: i.name,
          description: i.description,
          price: i.price,
          isAvailable: i.isAvailable,
          isVeg: i.isVeg,
          categoryId: i.categoryId,
          imageUrl: i.imageUrl,
          category: i.category ? { id: i.category._id, name: i.category.name, sortOrder: i.category.sortOrder } : null,
        }))}
        initialCategories={cats.map((c) => ({ id: c._id, name: c.name, sortOrder: c.sortOrder }))}
      />
    </div>
  );
}
