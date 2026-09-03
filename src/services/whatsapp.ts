import "server-only";

import { NON_TEXT_PREVIEWS } from "@/lib/constants";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { processInboundMessage } from "@/services/conversations";
import type { MetaWebhookPayload } from "@/types/whatsapp";
import type { InboundMessageInput } from "@/types/whatsapp";

function requireWhatsAppEnv() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) {
    throw new Error("WhatsApp Cloud API configuration is incomplete.");
  }
  return { accessToken, phoneNumberId };
}

function bytesToHex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(value: string) {
  return bytesToHex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

export async function verifyMetaSignature(body: string, signature: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = bytesToHex(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
  );
  return constantTimeEqual(signature.slice(7), digest);
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function nestedString(value: unknown, ...path: string[]) {
  let current = value;
  for (const key of path) current = objectValue(current)[key];
  return typeof current === "string" ? current : null;
}

function messagePreview(message: Record<string, unknown>, type: string) {
  if (type === "text") {
    return nestedString(message, "text", "body") || "Message";
  }
  const caption = nestedString(message, type, "caption");
  return caption || NON_TEXT_PREVIEWS[type] || "Unsupported message";
}

function messageText(message: Record<string, unknown>, type: string) {
  if (type === "text") return nestedString(message, "text", "body");
  return nestedString(message, type, "caption");
}

function deliveryStatus(status: string) {
  switch (status.toLowerCase()) {
    case "sent":
      return "SENT";
    case "delivered":
      return "DELIVERED";
    case "read":
      return "READ";
    case "failed":
      return "FAILED";
    default:
      return null;
  }
}

export function parseMetaWebhook(payload: MetaWebhookPayload) {
  const messages: InboundMessageInput[] = [];
  const statuses: Array<{
    id: string;
    status: "SENT" | "DELIVERED" | "READ" | "FAILED";
    payload: Record<string, unknown>;
  }> = [];
  let phoneNumberId: string | null = null;

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field !== "messages" || !change.value) continue;
      const value = change.value;
      phoneNumberId = value.metadata?.phone_number_id || phoneNumberId;
      const contactNames = new Map(
        (value.contacts || []).map((contact) => [
          contact.wa_id || "",
          contact.profile?.name || null,
        ]),
      );

      for (const rawMessage of value.messages || []) {
        const message = objectValue(rawMessage);
        const id = typeof message.id === "string" ? message.id : null;
        const from = typeof message.from === "string" ? message.from : null;
        const type = typeof message.type === "string" ? message.type : "unsupported";
        const timestamp =
          typeof message.timestamp === "string"
            ? new Date(Number(message.timestamp) * 1000)
            : new Date();
        if (!id || !from || Number.isNaN(timestamp.getTime())) continue;
        messages.push({
          whatsappMessageId: id,
          waId: from,
          phone: from,
          contactName: contactNames.get(from),
          timestamp,
          messageType: type,
          text: messageText(message, type),
          preview: messagePreview(message, type),
        });
      }

      for (const rawStatus of value.statuses || []) {
        const status = objectValue(rawStatus);
        const id = typeof status.id === "string" ? status.id : null;
        const mapped =
          typeof status.status === "string" ? deliveryStatus(status.status) : null;
        if (id && mapped) statuses.push({ id, status: mapped, payload: status });
      }
    }
  }
  return { messages, statuses, phoneNumberId };
}

export async function processWhatsAppWebhook(
  payload: MetaWebhookPayload,
  rawBody: string,
) {
  const db = getSupabaseAdmin();
  const externalEventId = await sha256(rawBody);
  const { data: event, error: eventError } = await db
    .from("webhook_events")
    .insert({
      provider: "META_WHATSAPP",
      external_event_id: externalEventId,
      payload,
      status: "RECEIVED",
    })
    .select("id")
    .single();

  if (eventError?.code === "23505") {
    return { duplicate: true, inbound: 0, statuses: 0 };
  }
  if (eventError) throw new Error(`Could not record webhook: ${eventError.message}`);

  let inbound = 0;
  let statuses = 0;
  try {
    const parsed = parseMetaWebhook(payload);
    for (const message of parsed.messages) {
      const result = await processInboundMessage(message);
      if (!result.duplicate) inbound += 1;
    }
    for (const status of parsed.statuses) {
      const { error } = await db
        .from("reminder_logs")
        .update({ delivery_status: status.status, delivery_result: status.payload })
        .eq("meta_message_id", status.id);
      if (error) throw new Error(`Could not record delivery status: ${error.message}`);
      statuses += 1;
    }

    const { error: healthError } = await db
      .from("businesses")
      .update({
        last_webhook_at: new Date().toISOString(),
        webhook_status: "HEALTHY",
        whatsapp_phone_number_id:
          parsed.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || null,
        whatsapp_business_account_id:
          process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || null,
      })
      .eq("id", "00000000-0000-4000-8000-000000000001");
    if (healthError) throw new Error(`Could not update webhook health: ${healthError.message}`);

    await db
      .from("webhook_events")
      .update({
        status: inbound || statuses ? "PROCESSED" : "IGNORED",
        processed_at: new Date().toISOString(),
      })
      .eq("id", event.id);
    return { duplicate: false, inbound, statuses };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown webhook error";
    await Promise.all([
      db
        .from("webhook_events")
        .update({
          status: "FAILED",
          processed_at: new Date().toISOString(),
          error_message: message,
        })
        .eq("id", event.id),
      db
        .from("businesses")
        .update({ webhook_status: "ERROR" })
        .eq("id", "00000000-0000-4000-8000-000000000001"),
    ]);
    throw error;
  }
}

export async function sendWhatsAppText(recipient: string, text: string) {
  const { accessToken, phoneNumberId } = requireWhatsAppEnv();
  const apiVersion = process.env.META_GRAPH_API_VERSION || "v24.0";
  const templateName = process.env.WHATSAPP_REMINDER_TEMPLATE_NAME;
  const normalizedRecipient = recipient.replace(/\D/g, "");
  if (!normalizedRecipient) throw new Error("Reminder recipient is not configured.");

  const message = templateName
    ? {
        messaging_product: "whatsapp",
        to: normalizedRecipient,
        type: "template",
        template: {
          name: templateName,
          language: {
            code: process.env.WHATSAPP_REMINDER_TEMPLATE_LANGUAGE || "en_US",
          },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text }],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedRecipient,
        type: "text",
        text: { preview_url: true, body: text },
      };

  const response = await fetch(
    `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
    },
  );
  const result = (await response.json()) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; code?: number; error_subcode?: number };
  };
  const messageId = result.messages?.[0]?.id;
  if (!response.ok || !messageId) {
    throw new Error(
      result.error?.message || `Meta WhatsApp request failed (${response.status}).`,
    );
  }
  return { httpStatus: response.status, messageId, result };
}
