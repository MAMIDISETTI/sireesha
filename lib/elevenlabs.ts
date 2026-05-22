// ElevenLabs TTS wrapper. Returns a public-facing audio URL or falls back to
// Twilio <Say> in the caller when not configured.

import axios from "axios";

const ELEVEN_URL = "https://api.elevenlabs.io/v1/text-to-speech";

export async function synthesizeSpeech(text: string): Promise<Buffer | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
  if (!apiKey) return null;

  try {
    const res = await axios.post(
      `${ELEVEN_URL}/${voiceId}`,
      {
        text,
        model_id: "eleven_turbo_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      },
      {
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
        responseType: "arraybuffer",
      }
    );
    return Buffer.from(res.data);
  } catch (err) {
    console.error("[elevenlabs] synth failed", err);
    return null;
  }
}
