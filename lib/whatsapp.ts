// WhatsApp conversation state machine — stored in Redis keyed by phone.

import { redis } from "./redis";

export type WaState =
  | "IDLE"
  | "BROWSING"
  | "ORDERING"
  | "CONFIRMING"
  | "PAYMENT_PENDING"
  | "DONE";

export interface CartItem {
  menuItemId: string;
  name: string;
  qty: number;
  price: number;
  customization?: string;
}

export interface WaSession {
  state: WaState;
  restaurantId: string;
  cart: CartItem[];
  history: { role: "user" | "assistant"; content: string }[];
  pendingOrderId?: string;
  updatedAt: number;
  optedOut?: boolean;
}

const TTL_SECONDS = 60 * 60 * 6; // 6h

function keyFor(phone: string) {
  return `whatsapp:${phone.replace(/[^+\d]/g, "")}`;
}

export async function getSession(phone: string): Promise<WaSession | null> {
  const raw = await redis.get(keyFor(phone));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as WaSession;
  } catch {
    return null;
  }
}

export async function saveSession(phone: string, session: WaSession): Promise<void> {
  session.updatedAt = Date.now();
  // Trim history to last 12 turns to keep prompt cheap.
  if (session.history.length > 12) session.history = session.history.slice(-12);
  await (redis as any).set(keyFor(phone), JSON.stringify(session), "EX", TTL_SECONDS);
}

export async function resetSession(phone: string): Promise<void> {
  await redis.del(keyFor(phone));
}

export function newSession(restaurantId: string): WaSession {
  return {
    state: "IDLE",
    restaurantId,
    cart: [],
    history: [],
    updatedAt: Date.now(),
  };
}

export function cartTotal(cart: CartItem[]): number {
  return cart.reduce((sum, i) => sum + i.price * i.qty, 0);
}

export function summarizeCart(cart: CartItem[]): string {
  if (cart.length === 0) return "Your cart is empty.";
  const lines = cart.map(
    (i) => `• ${i.qty}× ${i.name}${i.customization ? ` (${i.customization})` : ""} — ₹${(i.price * i.qty).toFixed(0)}`
  );
  lines.push(`\nTotal: ₹${cartTotal(cart).toFixed(0)}`);
  return lines.join("\n");
}
