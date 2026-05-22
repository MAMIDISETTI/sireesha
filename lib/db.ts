// Native MongoDB driver setup. Replaces the previous Prisma-based data layer.
// - Single shared MongoClient per Node process (cached on globalThis so HMR
//   in dev doesn't open new connections on every reload).
// - Collections are typed via the interfaces in lib/types.ts.
// - Indexes are created lazily on first use of getDb().

import { MongoClient, Db, Collection } from "mongodb";
import type { Restaurant, User, Customer, Category, MenuItem, Order } from "./types";
import { randomUUID } from "crypto";

declare global {
  // eslint-disable-next-line no-var
  var _mongoClient: MongoClient | undefined;
  // eslint-disable-next-line no-var
  var _mongoIndexed: boolean | undefined;
}

function getUri(): string {
  const uri = process.env.DATABASE_URL;
  if (!uri) throw new Error("DATABASE_URL is not set. Add your MongoDB URI to .env.");
  return uri;
}

async function getClient(): Promise<MongoClient> {
  if (global._mongoClient) return global._mongoClient;
  const client = new MongoClient(getUri(), {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10_000,
  });
  await client.connect();
  global._mongoClient = client;
  return client;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  // db() with no arg uses the database name from the URI.
  const db = client.db();
  if (!global._mongoIndexed) {
    await ensureIndexes(db);
    global._mongoIndexed = true;
  }
  return db;
}

export interface Collections {
  restaurants: Collection<Restaurant>;
  users: Collection<User>;
  customers: Collection<Customer>;
  categories: Collection<Category>;
  menuItems: Collection<MenuItem>;
  orders: Collection<Order>;
}

export async function getCollections(): Promise<Collections> {
  const db = await getDb();
  return {
    restaurants: db.collection<Restaurant>("restaurants"),
    users: db.collection<User>("users"),
    customers: db.collection<Customer>("customers"),
    categories: db.collection<Category>("categories"),
    menuItems: db.collection<MenuItem>("menuItems"),
    orders: db.collection<Order>("orders"),
  };
}

async function ensureIndexes(db: Db): Promise<void> {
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
  ]).catch((err) => {
    // Index creation errors shouldn't crash the app; log and continue.
    console.error("[db] ensureIndexes warning:", err?.message);
  });
}

export function newId(): string {
  return randomUUID();
}

export function now(): Date {
  return new Date();
}

// Attach customer documents to a list of orders in one batched lookup.
export async function attachCustomers<T extends { customerId: string | null }>(
  orders: T[]
): Promise<Array<T & { customer: Customer | null }>> {
  if (orders.length === 0) return [] as any;
  const ids = Array.from(new Set(orders.map((o) => o.customerId).filter(Boolean))) as string[];
  if (ids.length === 0) return orders.map((o) => ({ ...o, customer: null }));
  const { customers } = await getCollections();
  const list = await customers.find({ _id: { $in: ids } }).toArray();
  const byId = new Map(list.map((c) => [c._id, c]));
  return orders.map((o) => ({ ...o, customer: o.customerId ? byId.get(o.customerId) ?? null : null }));
}

// Attach category documents to a list of menu items.
export async function attachCategories<T extends { categoryId: string | null }>(
  items: T[]
): Promise<Array<T & { category: Category | null }>> {
  if (items.length === 0) return [] as any;
  const ids = Array.from(new Set(items.map((i) => i.categoryId).filter(Boolean))) as string[];
  if (ids.length === 0) return items.map((i) => ({ ...i, category: null }));
  const { categories } = await getCollections();
  const list = await categories.find({ _id: { $in: ids } }).toArray();
  const byId = new Map(list.map((c) => [c._id, c]));
  return items.map((i) => ({ ...i, category: i.categoryId ? byId.get(i.categoryId) ?? null : null }));
}
