// Rule-based recommendation engine.
// - Morning (6–11) → breakfast items
// - Repeat customer → their top items
// - Otherwise / fallback → best-selling items

import { getCollections } from "./db";

export interface Recommendation {
  id: string;
  name: string;
  price: number;
}

export async function recommend(restaurantId: string, customerPhone?: string): Promise<Recommendation[]> {
  const { menuItems, categories, customers, orders } = await getCollections();
  const hour = new Date().getHours();
  const recs: Recommendation[] = [];
  const seen = new Set<string>();

  function push(item: { _id: string; name: string; price: number }) {
    if (seen.has(item._id)) return;
    seen.add(item._id);
    recs.push({ id: item._id, name: item.name, price: item.price });
  }

  if (hour >= 6 && hour <= 11) {
    const breakfastCat = await categories.findOne({
      restaurantId,
      name: { $regex: "breakfast", $options: "i" },
    });
    if (breakfastCat) {
      const items = await menuItems
        .find({ restaurantId, isAvailable: true, categoryId: breakfastCat._id })
        .limit(3)
        .toArray();
      items.forEach(push);
    }
  }

  if (customerPhone) {
    const customer = await customers.findOne({ restaurantId, phone: customerPhone });
    if (customer) {
      const topItems = await orders
        .aggregate<{ _id: string; totalQty: number }>([
          { $match: { customerId: customer._id } },
          { $unwind: "$items" },
          { $match: { "items.menuItemId": { $ne: null } } },
          { $group: { _id: "$items.menuItemId", totalQty: { $sum: "$items.quantity" } } },
          { $sort: { totalQty: -1 } },
          { $limit: 3 },
        ])
        .toArray();
      const ids = topItems.map((t) => t._id);
      if (ids.length) {
        const items = await menuItems.find({ _id: { $in: ids }, isAvailable: true }).toArray();
        items.forEach(push);
      }
    }
  }

  if (recs.length < 3) {
    const popular = await orders
      .aggregate<{ _id: string; totalQty: number }>([
        { $match: { restaurantId } },
        { $unwind: "$items" },
        { $match: { "items.menuItemId": { $ne: null } } },
        { $group: { _id: "$items.menuItemId", totalQty: { $sum: "$items.quantity" } } },
        { $sort: { totalQty: -1 } },
        { $limit: 5 },
      ])
      .toArray();
    const ids = popular.map((p) => p._id);
    if (ids.length) {
      const items = await menuItems.find({ _id: { $in: ids }, isAvailable: true }).toArray();
      items.forEach(push);
    }
  }

  if (recs.length === 0) {
    const fallback = await menuItems.find({ restaurantId, isAvailable: true }).limit(3).toArray();
    fallback.forEach(push);
  }

  return recs.slice(0, 3);
}
