import { errorMessage, jsonError } from "@/lib/http";
import {
  processWhatsAppWebhook,
  verifyMetaSignature,
} from "@/services/whatsapp";
import type { MetaWebhookPayload } from "@/types/whatsapp";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (
    mode === "subscribe" &&
    token &&
    challenge &&
    token === process.env.WHATSAPP_VERIFY_TOKEN
  ) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  try {
    const signature = request.headers.get("x-hub-signature-256");
    if (!(await verifyMetaSignature(rawBody, signature))) {
      return new Response("Invalid signature", { status: 401 });
    }
    const payload = JSON.parse(rawBody) as MetaWebhookPayload;
    const result = await processWhatsAppWebhook(payload, rawBody);
    return Response.json({ received: true, ...result });
  } catch (error) {
    console.error("WhatsApp webhook failed", error);
    return jsonError(errorMessage(error));
  }
}
