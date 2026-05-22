// Quick MongoDB connectivity check. Run: npx tsx scripts/test-connection.ts
import "dotenv/config";
import { MongoClient } from "mongodb";

async function main() {
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    console.error("✗ DATABASE_URL is not set in .env");
    process.exit(1);
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  try {
    await client.connect();
    const db = client.db();
    const users = await db.collection("users").countDocuments();
    console.log(`✓ Connected to database "${db.databaseName}"`);
    console.log(`  users collection: ${users} document(s)`);
    if (users === 0) {
      console.log("\n  No users found — run: npm run db:seed");
    } else {
      const admin = await db.collection("users").findOne({ email: "admin@spicegarden.com" });
      console.log(admin ? "  ✓ admin@spicegarden.com exists" : "  ✗ admin@spicegarden.com missing — run: npm run db:seed");
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("✗ Connection failed:", msg);
    if (/bad auth|SCRAM|authentication failed/i.test(msg)) {
      console.error("\n  Fix: Atlas → Database Access → reset password → update .env DATABASE_URL");
    }
    process.exit(1);
  } finally {
    await client.close();
  }
}

main();
