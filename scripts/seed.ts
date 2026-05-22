// Seed script using the native mongodb driver.
// Run with: npm run db:seed

import "dotenv/config";
import { MongoClient } from "mongodb";
import bcrypt from "bcryptjs";

async function main() {
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    console.error("DATABASE_URL not set. Add it to .env first.");
    process.exit(1);
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  const db = client.db();
  const now = new Date();

  console.log(`Seeding "${db.databaseName}"...`);

  const restaurants = db.collection("restaurants");
  const users = db.collection("users");
  const categories = db.collection("categories");
  const menuItems = db.collection("menuItems");

  // ---- Indexes (idempotent) ----
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    restaurants.createIndex({ whatsappNumber: 1 }, { unique: true, sparse: true }),
    restaurants.createIndex({ voiceNumber: 1 }, { unique: true, sparse: true }),
    categories.createIndex({ restaurantId: 1, name: 1 }, { unique: true }),
    menuItems.createIndex({ restaurantId: 1 }),
    db.collection("customers").createIndex({ restaurantId: 1, phone: 1 }, { unique: true }),
  ]);

  // ---- Restaurant ----
  const restaurantId = "demo-restaurant";
  await restaurants.updateOne(
    { _id: restaurantId as any },
    {
      $set: {
        name: "Spice Garden",
        phone: "+919999999999",
        address: "MG Road, Bengaluru",
        whatsappNumber: "+14155238886",
        voiceNumber: "+10000000000",
        isActive: true,
        openingTime: "09:00",
        closingTime: "23:00",
        timezone: "Asia/Kolkata",
        currency: "INR",
        taxPercent: 5,
        twilioSid: null,
        twilioToken: null,
        razorpayKeyId: null,
        razorpaySecret: null,
        updatedAt: now,
      },
      $setOnInsert: { _id: restaurantId, createdAt: now },
    },
    { upsert: true }
  );

  // ---- Users ----
  const adminPass = await bcrypt.hash("admin@123", 10);
  const chefPass = await bcrypt.hash("chef@123", 10);

  await users.updateOne(
    { email: "admin@spicegarden.com" },
    {
      $set: {
        restaurantId,
        name: "Restaurant Admin",
        passwordHash: adminPass,
        role: "ADMIN",
        updatedAt: now,
      },
      $setOnInsert: {
        _id: "user-admin-demo" as any,
        email: "admin@spicegarden.com",
        createdAt: now,
      },
    },
    { upsert: true }
  );

  await users.updateOne(
    { email: "chef@spicegarden.com" },
    {
      $set: {
        restaurantId,
        name: "Head Chef",
        passwordHash: chefPass,
        role: "CHEF",
        updatedAt: now,
      },
      $setOnInsert: {
        _id: "user-chef-demo" as any,
        email: "chef@spicegarden.com",
        createdAt: now,
      },
    },
    { upsert: true }
  );

  // ---- Categories ----
  const categoriesData = [
    { name: "Starters", sortOrder: 1 },
    { name: "Main Course", sortOrder: 2 },
    { name: "Breads", sortOrder: 3 },
    { name: "Breakfast", sortOrder: 4 },
    { name: "Beverages", sortOrder: 5 },
    { name: "Desserts", sortOrder: 6 },
  ];

  const catIdByName: Record<string, string> = {};
  for (const c of categoriesData) {
    const id = `cat-${c.name.toLowerCase().replace(/\s+/g, "-")}`;
    catIdByName[c.name] = id;
    await categories.updateOne(
      { restaurantId, name: c.name },
      {
        $set: { sortOrder: c.sortOrder },
        $setOnInsert: { _id: id as any, restaurantId, name: c.name, createdAt: now },
      },
      { upsert: true }
    );
  }

  // ---- Menu items ----
  const items = [
    { name: "Paneer Tikka", price: 240, category: "Starters", isVeg: true, description: "Char-grilled cottage cheese cubes with spices." },
    { name: "Chicken 65", price: 280, category: "Starters", isVeg: false, description: "Spicy fried chicken with curry leaves." },
    { name: "Veg Manchurian", price: 220, category: "Starters", isVeg: true, description: "Indo-Chinese veg balls in tangy sauce." },
    { name: "Butter Chicken", price: 360, category: "Main Course", isVeg: false, description: "Creamy tomato-based chicken curry." },
    { name: "Paneer Butter Masala", price: 320, category: "Main Course", isVeg: true, description: "Rich paneer in a creamy tomato gravy." },
    { name: "Dal Makhani", price: 260, category: "Main Course", isVeg: true, description: "Slow-cooked black lentils." },
    { name: "Veg Biryani", price: 240, category: "Main Course", isVeg: true, description: "Fragrant basmati rice with vegetables." },
    { name: "Chicken Biryani", price: 320, category: "Main Course", isVeg: false, description: "Hyderabadi-style chicken dum biryani." },
    { name: "Butter Naan", price: 60, category: "Breads", isVeg: true, description: "Soft naan brushed with butter." },
    { name: "Garlic Naan", price: 80, category: "Breads", isVeg: true, description: "Naan with garlic & coriander." },
    { name: "Tandoori Roti", price: 35, category: "Breads", isVeg: true, description: "Whole-wheat clay-oven bread." },
    { name: "Masala Dosa", price: 140, category: "Breakfast", isVeg: true, description: "Crispy rice crepe with spiced potato." },
    { name: "Idli Sambar", price: 90, category: "Breakfast", isVeg: true, description: "Steamed rice cakes with lentil stew." },
    { name: "Poha", price: 80, category: "Breakfast", isVeg: true, description: "Flattened rice with peanuts & onions." },
    { name: "Masala Chai", price: 40, category: "Beverages", isVeg: true, description: "Spiced Indian tea." },
    { name: "Cold Coffee", price: 120, category: "Beverages", isVeg: true, description: "Iced coffee with milk." },
    { name: "Sweet Lassi", price: 90, category: "Beverages", isVeg: true, description: "Sweet yogurt drink." },
    { name: "Gulab Jamun", price: 90, category: "Desserts", isVeg: true, description: "Fried milk dumplings in sugar syrup." },
    { name: "Rasmalai", price: 120, category: "Desserts", isVeg: true, description: "Soft cottage cheese in saffron milk." },
  ];

  for (const it of items) {
    const id = `${restaurantId}-${it.name.toLowerCase().replace(/\s+/g, "-")}`;
    await menuItems.updateOne(
      { _id: id as any },
      {
        $set: {
          name: it.name,
          description: it.description,
          price: it.price,
          isAvailable: true,
          isVeg: it.isVeg,
          categoryId: catIdByName[it.category],
          imageUrl: null,
          updatedAt: now,
        },
        $setOnInsert: { _id: id, restaurantId, createdAt: now },
      },
      { upsert: true }
    );
  }

  console.log("✓ Seeded Spice Garden (id: demo-restaurant)");
  console.log("  Admin login: admin@spicegarden.com / admin@123");
  console.log("  Chef login:  chef@spicegarden.com  / chef@123");

  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
