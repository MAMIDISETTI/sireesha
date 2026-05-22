// Creates/refreshes MongoDB indexes. Run with: npm run db:indexes

import "dotenv/config";
import { MongoClient } from "mongodb";

async function main() {
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    console.error("DATABASE_URL not set.");
    process.exit(1);
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  const db = client.db();
  console.log(`Ensuring indexes on "${db.databaseName}"...`);

  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ restaurantId: 1 }),
    db.collection("restaurants").createIndex({ whatsappNumber: 1 }, { unique: true, sparse: true }),
    db.collection("restaurants").createIndex({ voiceNumber: 1 }, { unique: true, sparse: true }),
    db.collection("customers").createIndex({ restaurantId: 1, phone: 1 }, { unique: true }),
    db.collection("customers").createIndex({ restaurantId: 1 }),
    db.collection("categories").createIndex({ restaurantId: 1, name: 1 }, { unique: true }),
    db.collection("menuItems").createIndex({ restaurantId: 1 }),
    db.collection("menuItems").createIndex({ categoryId: 1 }),
    db.collection("orders").createIndex({ restaurantId: 1, status: 1 }),
    db.collection("orders").createIndex({ restaurantId: 1, createdAt: -1 }),
    db.collection("orders").createIndex({ customerId: 1 }),
    db.collection("orders").createIndex({ paymentProviderId: 1 }, { sparse: true }),
  ]);

  console.log("✓ Indexes ensured.");
  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
