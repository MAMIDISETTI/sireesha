// Twilio Voice webhook. Conversational flow:
// greet → ask → parse → repeat → confirm → send WhatsApp link → hang up.

import { NextRequest, NextResponse } from "next/server";
import { VoiceResponse, sendWhatsApp, validateTwilioSignature } from "@/lib/twilio";
import { getCollections } from "@/lib/db";
import { parseOrderWithGPT } from "@/lib/openai";
import { matchMenuItem } from "@/lib/menu-match";
import { redis } from "@/lib/redis";
import { createOrder } from "@/lib/order-service";

export const dynamic = "force-dynamic";

async function readForm(req: NextRequest) {
  const text = await req.text();
  const params = new URLSearchParams(text);
  const obj: Record<string, string> = {};
  params.forEach((v, k) => (obj[k] = v));
  return obj;
}

function xml(twiml: any) {
  return new NextResponse(twiml.toString(), { headers: { "Content-Type": "text/xml" } });
}

const VOICE_TTL = 60 * 30;
const key = (callSid: string) => `voice:${callSid}`;

interface VoiceState {
  restaurantId: string;
  callerNumber: string;
  cart: { menuItemId: string; name: string; qty: number; price: number; customization?: string }[];
  step: "GREETING" | "TAKING_ORDER" | "CONFIRMING" | "DONE";
  attempts: number;
}

async function getState(callSid: string): Promise<VoiceState | null> {
  const raw = await redis.get(key(callSid));
  return raw ? JSON.parse(raw) : null;
}
async function setState(callSid: string, s: VoiceState) {
  await (redis as any).set(key(callSid), JSON.stringify(s), "EX", VOICE_TTL);
}

export async function POST(req: NextRequest) {
  const form = await readForm(req);

  const ok = validateTwilioSignature({
    signature: req.headers.get("x-twilio-signature"),
    url: process.env.APP_URL ? `${process.env.APP_URL}/api/webhooks/voice` : req.url,
    params: form,
  });
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 403 });

  const callSid = form.CallSid;
  const to = form.To;
  const from = form.From;

  const { restaurants, menuItems } = await getCollections();
  const restaurant =
    (await restaurants.findOne({ voiceNumber: to })) ||
    (await restaurants.findOne({}));

  if (!restaurant) {
    const twiml = new VoiceResponse();
    twiml.say("Sorry, this service is currently unavailable. Goodbye.");
    twiml.hangup();
    return xml(twiml);
  }

  let state = await getState(callSid);
  if (!state) {
    state = {
      restaurantId: restaurant._id,
      callerNumber: from || "",
      cart: [],
      step: "GREETING",
      attempts: 0,
    };
  }

  const twiml = new VoiceResponse();
  const baseUrl = process.env.APP_URL || `${req.nextUrl.origin}`;

  if (state.step === "GREETING") {
    state.step = "TAKING_ORDER";
    await setState(callSid, state);
    const gather = twiml.gather({
      input: ["speech"] as any,
      action: `${baseUrl}/api/webhooks/voice`,
      method: "POST",
      speechTimeout: "auto",
      language: "en-IN",
    });
    gather.say(
      { voice: "Polly.Aditi" } as any,
      `Hello! Welcome to ${restaurant.name}. What would you like to order today?`
    );
    twiml.redirect(`${baseUrl}/api/webhooks/voice`);
    return xml(twiml);
  }

  const speech = (form.SpeechResult || "").trim();
  const confidence = parseFloat(form.Confidence || "0");

  if (!speech) {
    state.attempts += 1;
    if (state.attempts > 2) {
      twiml.say("Sorry, I couldn't hear you. Please try again later.");
      twiml.hangup();
      await setState(callSid, state);
      return xml(twiml);
    }
    const gather = twiml.gather({
      input: ["speech"] as any,
      action: `${baseUrl}/api/webhooks/voice`,
      method: "POST",
      speechTimeout: "auto",
      language: "en-IN",
    });
    gather.say("Sorry, I didn't catch that. Could you repeat your order?");
    twiml.redirect(`${baseUrl}/api/webhooks/voice`);
    await setState(callSid, state);
    return xml(twiml);
  }

  if (state.step === "CONFIRMING") {
    if (/yes|confirm|correct|right|ok/i.test(speech)) {
      try {
        const order = await createOrder({
          restaurantId: state.restaurantId,
          channel: "VOICE",
          customerPhone: state.callerNumber,
          items: state.cart.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.qty,
            customization: c.customization,
          })),
        });
        state.step = "DONE";
        await setState(callSid, state);

        if (state.callerNumber && order.paymentLink) {
          sendWhatsApp(
            state.callerNumber,
            `Thanks for ordering at ${restaurant.name}! Pay here to confirm:\n${order.paymentLink}`
          ).catch(() => {});
        }

        const short = order._id.slice(-6).toUpperCase();
        twiml.say(
          `Great! Your order ${short} is confirmed. Total ${order.totalAmount.toFixed(
            0
          )} rupees. We've sent a payment link to your WhatsApp. Thank you!`
        );
        twiml.hangup();
        return xml(twiml);
      } catch (err: any) {
        twiml.say(`Sorry, we couldn't place your order: ${err?.message || "please try again"}. Goodbye.`);
        twiml.hangup();
        return xml(twiml);
      }
    } else if (/no|cancel|change/i.test(speech)) {
      state.step = "TAKING_ORDER";
      state.cart = [];
      await setState(callSid, state);
      const gather = twiml.gather({
        input: ["speech"] as any,
        action: `${baseUrl}/api/webhooks/voice`,
        method: "POST",
        speechTimeout: "auto",
        language: "en-IN",
      });
      gather.say("Okay, let's start over. What would you like to order?");
      twiml.redirect(`${baseUrl}/api/webhooks/voice`);
      return xml(twiml);
    }
  }

  if (confidence < 0.5) {
    twiml.say("Let me connect you with our staff. Please hold on.");
    twiml.hangup();
    return xml(twiml);
  }

  const menu = await menuItems.find({ restaurantId: state.restaurantId }).toArray();
  const parsed = await parseOrderWithGPT({
    userMessage: speech,
    menu: menu.map((m) => ({ name: m.name, price: m.price, isAvailable: m.isAvailable })),
  });

  if (parsed.items.length === 0) {
    const gather = twiml.gather({
      input: ["speech"] as any,
      action: `${baseUrl}/api/webhooks/voice`,
      method: "POST",
      speechTimeout: "auto",
      language: "en-IN",
    });
    gather.say(parsed.clarificationMessage || "Could you tell me what you'd like to order?");
    twiml.redirect(`${baseUrl}/api/webhooks/voice`);
    await setState(callSid, state);
    return xml(twiml);
  }

  for (const it of parsed.items) {
    const m = matchMenuItem(it.name, menu);
    if (!m || !m.menuItem.isAvailable) continue;
    const existing = state.cart.find((c) => c.menuItemId === m.menuItem._id);
    if (existing) existing.qty += it.qty;
    else
      state.cart.push({
        menuItemId: m.menuItem._id,
        name: m.menuItem.name,
        qty: it.qty,
        price: m.menuItem.price,
        customization: it.customization,
      });
  }

  if (state.cart.length === 0) {
    twiml.say("Sorry, we don't have those items available. Goodbye.");
    twiml.hangup();
    return xml(twiml);
  }

  const summary = state.cart.map((c) => `${c.qty} ${c.name}`).join(", ");
  const total = state.cart.reduce((s, c) => s + c.qty * c.price, 0);
  state.step = "CONFIRMING";
  await setState(callSid, state);

  const gather = twiml.gather({
    input: ["speech"] as any,
    action: `${baseUrl}/api/webhooks/voice`,
    method: "POST",
    speechTimeout: "auto",
    language: "en-IN",
  });
  gather.say(`I have ${summary}. Total ${total.toFixed(0)} rupees. Shall I confirm the order?`);
  twiml.redirect(`${baseUrl}/api/webhooks/voice`);
  return xml(twiml);
}

export async function GET() {
  return NextResponse.json({ status: "ok", endpoint: "voice-webhook" });
}
