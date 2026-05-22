// Background worker for payment reminders.
// Reminders auto-stop once paymentStatus === "PAID".

import "dotenv/config";
import Bull from "bull";
import { MongoClient } from "mongodb";
import twilio from "twilio";

const uri = process.env.DATABASE_URL;
if (!uri) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
let connected = false;

async function db() {
  if (!connected) {
    await client.connect();
    connected = true;
  }
  return client.db();
}

const queue = new Bull("orders", process.env.REDIS_URL || "redis://localhost:6379");

const twClient = (() => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  return twilio(sid, token);
})();

async function sendWhatsApp(to: string, body: string) {
  const from = process.env.TWILIO_WHATSAPP_NUMBER;
  if (!twClient || !from) {
    console.log(`[worker:DEV] WhatsApp to ${to}: ${body}`);
    return;
  }
  await twClient.messages.create({
    from,
    to: to.startsWith("whatsapp:") ? to : `whatsapp:${to}`,
    body,
  });
}

queue.process("payment-reminder", async (job) => {
  const { orderId, attempt = 1 } = job.data;
  const database = await db();
  const orders = database.collection("orders");
  const customers = database.collection("customers");

  const order = await orders.findOne({ _id: orderId });
  if (!order) return;
  if (order.paymentStatus === "PAID" || order.status === "CANCELLED") {
    console.log(`[worker] payment received, stopping reminder for ${orderId}`);
    return;
  }
  if (!order.customerId) return;

  const customer = await customers.findOne({ _id: order.customerId });
  if (!customer || customer.optedOut || !customer.phone || !order.paymentLink) return;

  const short = order._id.toString().slice(-6).toUpperCase();
  await sendWhatsApp(
    customer.phone,
    `Reminder: complete payment for order #${short} (₹${order.totalAmount.toFixed(0)}):\n${order.paymentLink}\n\nReply STOP to opt out.`
  );

  if (attempt < 3) {
    await queue.add(
      "payment-reminder",
      { orderId, attempt: attempt + 1 },
      { delay: 10 * 60 * 1000 }
    );
  }
});

console.log("Order worker started");
