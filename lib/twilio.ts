import twilio from "twilio";

let _client: twilio.Twilio | null = null;

export function getTwilio(): twilio.Twilio | null {
  if (_client) return _client;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  _client = twilio(sid, token);
  return _client;
}

export function validateTwilioSignature(opts: {
  signature: string | null;
  url: string;
  params: Record<string, string>;
}): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !opts.signature) {
    return process.env.NODE_ENV !== "production"; // permissive in dev
  }
  return twilio.validateRequest(token, opts.signature, opts.url, opts.params);
}

export async function sendWhatsApp(to: string, body: string): Promise<boolean> {
  const client = getTwilio();
  const from = process.env.TWILIO_WHATSAPP_NUMBER;
  if (!client || !from) {
    console.log(`[whatsapp:DEV] -> ${to}: ${body}`);
    return false;
  }
  try {
    const dest = to.startsWith("whatsapp:") ? to : `whatsapp:${to}`;
    await client.messages.create({ from, to: dest, body });
    return true;
  } catch (err) {
    console.error("[whatsapp] send failed", err);
    return false;
  }
}

export const VoiceResponse = twilio.twiml.VoiceResponse;
export const MessagingResponse = twilio.twiml.MessagingResponse;
