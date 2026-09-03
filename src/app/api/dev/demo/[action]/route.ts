import { z } from "zod";

import { DEMO_BUSINESS_ID } from "@/lib/constants";
import { errorMessage, jsonError, noStoreJson } from "@/lib/http";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  processInboundMessage,
  processOutboundMessage,
} from "@/services/conversations";
import { previewReminderDigest, scanAndSendReminders } from "@/services/reminders";

const incomingSchema = z.object({
  name: z.string().min(1).max(100),
  phone: z.string().regex(/^\+?\d{8,20}$/),
  message: z.string().min(1).max(2000),
});

function developmentOnly() {
  return process.env.NODE_ENV === "development";
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  if (!developmentOnly()) return new Response(null, { status: 404 });
  try {
    const { action } = await params;
    const body = await request.json().catch(() => ({}));
    if (action === "incoming" || action === "overdue") {
      const parsed = incomingSchema.safeParse(body);
      if (!parsed.success) return jsonError("Enter a valid name, phone and message.", 400);
      const timestamp =
        action === "overdue"
          ? new Date(Date.now() - 2 * 60 * 60 * 1000)
          : new Date();
      return noStoreJson(
        await processInboundMessage({
          whatsappMessageId: `demo-in-${crypto.randomUUID()}`,
          waId: parsed.data.phone.replace(/\D/g, ""),
          phone: parsed.data.phone.replace(/\D/g, ""),
          contactName: parsed.data.name,
          timestamp,
          messageType: "text",
          text: parsed.data.message,
          preview: parsed.data.message,
        }),
      );
    }

    if (action === "outgoing") {
      const parsed = incomingSchema.safeParse(body);
      if (!parsed.success) return jsonError("Enter a valid name, phone and message.", 400);
      return noStoreJson(
        await processOutboundMessage({
          whatsappMessageId: `demo-out-${crypto.randomUUID()}`,
          waId: parsed.data.phone.replace(/\D/g, ""),
          phone: parsed.data.phone.replace(/\D/g, ""),
          timestamp: new Date(),
          messageType: "text",
          text: parsed.data.message,
          preview: parsed.data.message,
        }),
      );
    }

    if (action === "scan") return noStoreJson(await scanAndSendReminders());
    if (action === "digest") return noStoreJson({ digest: await previewReminderDigest() });
    if (action === "reset") {
      const db = getSupabaseAdmin();
      const { error } = await db
        .from("contacts")
        .delete()
        .eq("business_id", DEMO_BUSINESS_ID);
      if (error) throw new Error(`Could not reset demo data: ${error.message}`);
      return noStoreJson({ reset: true });
    }
    return jsonError("Unknown demo action.", 404);
  } catch (error) {
    console.error("Demo action failed", error);
    return jsonError(errorMessage(error));
  }
}
