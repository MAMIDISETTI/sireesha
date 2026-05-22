import OpenAI from "openai";

let _client: OpenAI | null = null;

export function getOpenAI(): OpenAI | null {
  if (_client) return _client;
  if (!process.env.OPENAI_API_KEY) return null;
  _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return _client;
}

export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const WHISPER_MODEL = process.env.OPENAI_WHISPER_MODEL || "whisper-1";

export interface ParsedOrderItem {
  name: string;
  qty: number;
  customization?: string;
}

export interface ParsedOrder {
  items: ParsedOrderItem[];
  isOrder: boolean;
  requiresClarification: boolean;
  clarificationMessage?: string;
  reply?: string;
  confidence?: number;
}

const SYSTEM_PROMPT = `You are a friendly restaurant ordering assistant.
Extract order items, quantities, and customizations from customer messages.
Always reply in valid JSON ONLY (no markdown, no prose), conforming to:

{
  "items": [{ "name": "string", "qty": number, "customization": "string | null" }],
  "isOrder": boolean,
  "requiresClarification": boolean,
  "clarificationMessage": "string | null",
  "reply": "string - short conversational reply to send back to the customer (under 240 chars)",
  "confidence": number (0..1)
}

Rules:
- If the customer is browsing or chatting (not placing an order), set isOrder=false.
- If items mentioned are ambiguous or not on the provided menu, set requiresClarification=true and ask in clarificationMessage.
- Match item names to the provided menu only. Suggest the closest match if obvious typos.
- Out-of-stock items must never be accepted; suggest available alternatives.
- Currency is INR. Be concise and warm.`;

export async function parseOrderWithGPT(opts: {
  userMessage: string;
  menu: { name: string; price: number; isAvailable: boolean }[];
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<ParsedOrder> {
  const client = getOpenAI();
  const menuList = opts.menu
    .map((m) => `- ${m.name} — ₹${m.price}${m.isAvailable ? "" : " (OUT OF STOCK)"}`)
    .join("\n");

  if (!client) {
    return fallbackParse(opts.userMessage, opts.menu);
  }

  try {
    const completion = await client.chat.completions.create({
      model: OPENAI_MODEL,
      response_format: { type: "json_object" },
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "system", content: `Today's menu:\n${menuList}` },
        ...(opts.history ?? []).map((h) => ({ role: h.role, content: h.content })),
        { role: "user", content: opts.userMessage },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(raw) as ParsedOrder;
    return normalize(parsed);
  } catch (err) {
    console.error("[openai] parseOrderWithGPT failed", err);
    return fallbackParse(opts.userMessage, opts.menu);
  }
}

function normalize(p: Partial<ParsedOrder>): ParsedOrder {
  return {
    items: (p.items ?? []).map((i) => ({
      name: String(i.name ?? "").trim(),
      qty: Math.max(1, Number(i.qty ?? 1)),
      customization: i.customization || undefined,
    })),
    isOrder: Boolean(p.isOrder),
    requiresClarification: Boolean(p.requiresClarification),
    clarificationMessage: p.clarificationMessage || undefined,
    reply: p.reply || undefined,
    confidence: typeof p.confidence === "number" ? p.confidence : 0.5,
  };
}

// Heuristic fallback when OPENAI_API_KEY isn't set — keeps dev usable.
function fallbackParse(message: string, menu: { name: string; isAvailable: boolean }[]): ParsedOrder {
  const lower = message.toLowerCase();
  const items: ParsedOrderItem[] = [];
  for (const m of menu) {
    if (!m.isAvailable) continue;
    const re = new RegExp(`(\\d+)?\\s*(?:x\\s*)?${escapeRe(m.name.toLowerCase())}`);
    const match = lower.match(re);
    if (match) {
      items.push({ name: m.name, qty: match[1] ? parseInt(match[1], 10) : 1 });
    }
  }
  const isOrder = items.length > 0;
  return {
    items,
    isOrder,
    requiresClarification: !isOrder && /order|want|need|get me/i.test(message),
    clarificationMessage: !isOrder ? "Could you tell me what you'd like to order? You can ask for our menu." : undefined,
    reply: isOrder
      ? `Got it! ${items.map((i) => `${i.qty}× ${i.name}`).join(", ")}. Reply YES to confirm.`
      : "Hi! Welcome. Type MENU to see what we have today.",
    confidence: isOrder ? 0.7 : 0.4,
  };
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function transcribeAudio(buffer: Buffer, filename = "audio.wav"): Promise<string | null> {
  const client = getOpenAI();
  if (!client) return null;
  try {
    const blob = new Blob([new Uint8Array(buffer)], { type: "audio/wav" });
    const file = new File([blob], filename, { type: "audio/wav" });
    const r = await client.audio.transcriptions.create({
      file,
      model: WHISPER_MODEL,
    });
    return r.text;
  } catch (err) {
    console.error("[whisper] transcribe failed", err);
    return null;
  }
}
