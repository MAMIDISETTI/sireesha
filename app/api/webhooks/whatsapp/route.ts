import { NextRequest, NextResponse } from "next/server";
import { getCollections, newId, now } from "@/lib/db";
import {
  getSession,
  saveSession,
  resetSession,
  newSession,
  summarizeCart,
  type WaSession,
  type CartItem,
} from "@/lib/whatsapp";
import { parseOrderWithGPT } from "@/lib/openai";
import { matchMenuItem } from "@/lib/menu-match";
import { MessagingResponse, validateTwilioSignature } from "@/lib/twilio";
import { createOrder } from "@/lib/order-service";
import { recommend } from "@/lib/recommend";

export const dynamic = "force-dynamic";

async function readForm(req: NextRequest) {
  const text = await req.text();
  const params = new URLSearchParams(text);
  const obj: Record<string, string> = {};
  params.forEach((v, k) => (obj[k] = v));
  return { rawText: text, obj };
}

function twimlReply(body: string) {
  const twiml = new MessagingResponse();
  twiml.message(body);
  return new NextResponse(twiml.toString(), { headers: { "Content-Type": "text/xml" } });
}

export async function POST(req: NextRequest) {
  const { obj: form } = await readForm(req);

  const ok = validateTwilioSignature({
    signature: req.headers.get("x-twilio-signature"),
    url: process.env.APP_URL ? `${process.env.APP_URL}/api/webhooks/whatsapp` : req.url,
    params: form,
  });
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 403 });

  const from = (form.From || "").replace("whatsapp:", "");
  const to = (form.To || "").replace("whatsapp:", "");
  const body = (form.Body || "").trim();

  if (!from || !body) return new NextResponse("", { status: 200 });

  const { restaurants, customers } = await getCollections();
  const restaurant =
    (await restaurants.findOne({ whatsappNumber: to })) ||
    (await restaurants.findOne({}));
  if (!restaurant) return twimlReply("This service is currently unavailable.");

  // Opt-out / opt-in
  if (/^stop$/i.test(body)) {
    await customers.updateOne(
      { restaurantId: restaurant._id, phone: from },
      {
        $set: { optedOut: true, updatedAt: now() },
        $setOnInsert: {
          _id: newId(),
          restaurantId: restaurant._id,
          phone: from,
          name: null,
          createdAt: now(),
        },
      },
      { upsert: true }
    );
    await resetSession(from);
    return twimlReply("You've been opted out of messages. Reply START to resume.");
  }
  if (/^start$/i.test(body)) {
    await customers.updateMany(
      { restaurantId: restaurant._id, phone: from },
      { $set: { optedOut: false, updatedAt: now() } }
    );
  }

  let session = (await getSession(from)) ?? newSession(restaurant._id);
  session.restaurantId = restaurant._id;
  session.history.push({ role: "user", content: body });

  const reply = await handleMessage(session, body, restaurant._id, from);

  session.history.push({ role: "assistant", content: reply });
  await saveSession(from, session);
  return twimlReply(reply);
}

async function handleMessage(session: WaSession, body: string, restaurantId: string, phone: string): Promise<string> {
  const lower = body.toLowerCase().trim();
  const { categories, menuItems } = await getCollections();

  if (/^(reset|cancel|new)$/.test(lower)) {
    session.state = "IDLE";
    session.cart = [];
    session.pendingOrderId = undefined;
    return "Cart cleared. Type MENU to start over, or just tell me what you'd like to order.";
  }

  if (lower === "menu") {
    const cats = await categories.find({ restaurantId }).sort({ sortOrder: 1 }).toArray();
    session.state = "BROWSING";
    return [
      `Here are our categories:`,
      ...cats.map((c, i) => `${i + 1}. ${c.name}`),
      `\nReply with a category name (e.g. "Starters") or just tell me what you'd like to order.`,
    ].join("\n");
  }
  if (lower === "cart") return summarizeCart(session.cart);
  if (lower === "help") {
    return "Type MENU to see categories, CART to view cart, CANCEL to start over, or just tell me what you'd like to order!";
  }

  if (session.state === "CONFIRMING") {
    if (/^(yes|y|confirm|ok|sure)/i.test(lower)) {
      return await confirmAndPlaceOrder(session, phone);
    }
    if (/^(no|n|cancel)/i.test(lower)) {
      session.state = "ORDERING";
      return "No worries — what would you like to change?";
    }
    return "Please reply YES to confirm or NO to cancel.";
  }

  if (session.state === "BROWSING") {
    const cat = await categories.findOne({
      restaurantId,
      name: { $regex: `^${escapeRegex(body)}$`, $options: "i" },
    });
    if (cat) {
      const items = await menuItems
        .find({ categoryId: cat._id, isAvailable: true })
        .sort({ name: 1 })
        .toArray();
      session.state = "ORDERING";
      return [
        `*${cat.name}*`,
        ...items.map((i) => `• ${i.name} — ₹${i.price.toFixed(0)}`),
        `\nTell me what you'd like and how many. e.g. "2 Butter Naan, 1 Paneer Tikka"`,
      ].join("\n");
    }
  }

  const menu = await menuItems.find({ restaurantId }).toArray();
  const parsed = await parseOrderWithGPT({
    userMessage: body,
    menu: menu.map((m) => ({ name: m.name, price: m.price, isAvailable: m.isAvailable })),
    history: session.history.slice(-6),
  });

  if (parsed.requiresClarification && parsed.items.length === 0) {
    return parsed.clarificationMessage || parsed.reply || "Could you clarify what you'd like?";
  }

  if (!parsed.isOrder && parsed.items.length === 0) {
    const recs = await recommend(restaurantId, phone);
    const recText = recs.length
      ? `\n\nPopular right now:\n${recs.map((r) => `• ${r.name} — ₹${r.price.toFixed(0)}`).join("\n")}`
      : "";
    return (parsed.reply || "Hi! Type MENU to browse, or tell me what you'd like to order.") + recText;
  }

  const added: string[] = [];
  const missed: string[] = [];
  for (const it of parsed.items) {
    const matched = matchMenuItem(it.name, menu);
    if (!matched || !matched.menuItem.isAvailable) {
      missed.push(it.name);
      continue;
    }
    const existing = session.cart.find((c) => c.menuItemId === matched.menuItem._id);
    if (existing) {
      existing.qty += it.qty;
      if (it.customization) existing.customization = it.customization;
    } else {
      const cartItem: CartItem = {
        menuItemId: matched.menuItem._id,
        name: matched.menuItem.name,
        qty: it.qty,
        price: matched.menuItem.price,
        customization: it.customization,
      };
      session.cart.push(cartItem);
    }
    added.push(`${it.qty}× ${matched.menuItem.name}`);
  }

  let response = "";
  if (added.length) response += `Added: ${added.join(", ")}.\n\n${summarizeCart(session.cart)}`;
  if (missed.length) response += `\n\nSorry, I couldn't find: ${missed.join(", ")}. Try MENU.`;

  if (session.cart.length > 0) {
    session.state = "CONFIRMING";
    response += `\n\nReply YES to confirm and get a payment link, or keep adding items.`;
  } else {
    session.state = "ORDERING";
  }

  return response || parsed.reply || "Tell me what you'd like to order.";
}

async function confirmAndPlaceOrder(session: WaSession, phone: string): Promise<string> {
  if (session.cart.length === 0) {
    session.state = "IDLE";
    return "Your cart is empty. Type MENU to start ordering.";
  }
  try {
    const order = await createOrder({
      restaurantId: session.restaurantId,
      channel: "WHATSAPP",
      customerPhone: phone,
      items: session.cart.map((c) => ({
        menuItemId: c.menuItemId,
        quantity: c.qty,
        customization: c.customization,
      })),
    });

    session.state = "PAYMENT_PENDING";
    session.pendingOrderId = order._id;
    session.cart = [];

    const short = order._id.slice(-6).toUpperCase();
    let reply = `Order #${short} placed! Total: ₹${order.totalAmount.toFixed(0)}.`;
    if (order.paymentLink) reply += `\n\nPay securely here:\n${order.paymentLink}`;
    reply += `\n\nWe'll keep you updated.`;
    return reply;
  } catch (err: any) {
    console.error("[whatsapp] confirm failed", err);
    return `Sorry, couldn't place the order: ${err?.message || "unknown error"}. Try again.`;
  }
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
