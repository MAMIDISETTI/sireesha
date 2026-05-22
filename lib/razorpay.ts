import Razorpay from "razorpay";
import crypto from "crypto";

let _client: Razorpay | null = null;

export function getRazorpay(): Razorpay | null {
  if (_client) return _client;
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  _client = new Razorpay({ key_id, key_secret });
  return _client;
}

export interface PaymentLinkInput {
  orderId: string;
  amountInPaise: number;
  customerName?: string;
  customerPhone?: string;
  description?: string;
  callbackUrl?: string;
}

export async function createPaymentLink(input: PaymentLinkInput): Promise<{ id: string; short_url: string }> {
  const client = getRazorpay();
  if (!client) {
    // Dev fallback — returns a deterministic mock URL so the rest of the flow works.
    const mockUrl = `${process.env.APP_URL || "http://localhost:3000"}/mock-pay/${input.orderId}`;
    console.warn(`[razorpay:DEV] mock payment link: ${mockUrl}`);
    return { id: `mock_${input.orderId}`, short_url: mockUrl };
  }

  const link = await client.paymentLink.create({
    amount: input.amountInPaise,
    currency: "INR",
    accept_partial: false,
    description: input.description || `Order ${input.orderId}`,
    reference_id: input.orderId,
    customer: {
      name: input.customerName || "Customer",
      contact: input.customerPhone || undefined,
    },
    notify: { sms: false, email: false },
    callback_url: input.callbackUrl,
    callback_method: input.callbackUrl ? "get" : undefined,
  } as any);

  return { id: link.id, short_url: link.short_url };
}

export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}
