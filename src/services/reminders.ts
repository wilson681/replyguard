import "server-only";

import { DEMO_BUSINESS_ID } from "@/lib/constants";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  buildReminderDigest,
  calculateReminderEligibility,
  createReminderDedupeKey,
} from "@/features/reminders/domain";
import { wakeExpiredSnoozes } from "@/services/dashboard";
import { sendWhatsAppText } from "@/services/whatsapp";
import type {
  ConversationWithContact,
  ReminderSettings,
} from "@/types/database";

interface ReminderLogRow {
  conversation_id: string;
  dedupe_key: string;
  sent_at: string | null;
  delivery_status: string;
}

export async function scanAndSendReminders(now = new Date()) {
  await wakeExpiredSnoozes(now);
  const db = getSupabaseAdmin();
  const [settingsResult, conversationsResult] = await Promise.all([
    db
      .from("reminder_settings")
      .select("*")
      .eq("business_id", DEMO_BUSINESS_ID)
      .single(),
    db
      .from("conversations")
      .select("*, contact:contacts(*)")
      .eq("business_id", DEMO_BUSINESS_ID)
      .eq("status", "PENDING")
      .order("last_customer_message_at", { ascending: true }),
  ]);
  if (settingsResult.error)
    throw new Error(`Could not load reminder settings: ${settingsResult.error.message}`);
  if (conversationsResult.error)
    throw new Error(`Could not load pending conversations: ${conversationsResult.error.message}`);

  const settings = settingsResult.data as ReminderSettings;
  const conversations = conversationsResult.data as unknown as ConversationWithContact[];
  const ids = conversations.map((conversation) => conversation.id);
  const { data: logs, error: logsError } = ids.length
    ? await db
        .from("reminder_logs")
        .select("conversation_id,dedupe_key,sent_at,delivery_status")
        .in("conversation_id", ids)
        .order("created_at", { ascending: false })
    : { data: [] as ReminderLogRow[], error: null };
  if (logsError) throw new Error(`Could not load reminder history: ${logsError.message}`);

  const reminderLogs = (logs || []) as ReminderLogRow[];
  const eligible = conversations.filter((conversation) => {
    const currentMessagePrefix = `${conversation.id}:${conversation.last_customer_message_at || "missing"}:`;
    const lastSuccess = reminderLogs.find(
      (log) =>
        log.conversation_id === conversation.id &&
        log.dedupe_key.startsWith(currentMessagePrefix) &&
        ["SENT", "DELIVERED", "READ"].includes(log.delivery_status),
    );
    return calculateReminderEligibility({
      conversation,
      settings,
      lastSuccessfulReminderAt: lastSuccess?.sent_at,
      now,
    }).eligible;
  });

  if (!eligible.length) {
    return { checked: conversations.length, eligible: 0, sent: false };
  }

  const batchId = crypto.randomUUID();
  const claimed: ConversationWithContact[] = [];
  for (const conversation of eligible) {
    const dedupeKey = createReminderDedupeKey(
      conversation,
      reminderLogs.map((log) => log.dedupe_key),
    );
    const { error } = await db.from("reminder_logs").insert({
      business_id: DEMO_BUSINESS_ID,
      conversation_id: conversation.id,
      reminder_batch_id: batchId,
      dedupe_key: dedupeKey,
      type: "DIGEST",
      delivery_status: "PROCESSING",
    });
    if (!error) claimed.push(conversation);
    else if (error.code !== "23505")
      throw new Error(`Could not claim reminder: ${error.message}`);
  }

  if (!claimed.length) {
    return { checked: conversations.length, eligible: eligible.length, sent: false };
  }

  const appUrl = process.env.APP_URL || "http://localhost:3000";
  const digest = buildReminderDigest(claimed, appUrl, now);
  const recipient =
    process.env.WHATSAPP_REMINDER_RECIPIENT || settings.reminder_recipient;

  try {
    if (!recipient) throw new Error("Reminder recipient is not configured.");
    const delivery = await sendWhatsAppText(recipient, digest);
    const { error } = await db
      .from("reminder_logs")
      .update({
        meta_message_id: delivery.messageId,
        sent_at: now.toISOString(),
        delivery_status: "SENT",
        delivery_result: delivery.result,
      })
      .eq("reminder_batch_id", batchId);
    if (error) throw new Error(`Could not record reminder result: ${error.message}`);
    return {
      checked: conversations.length,
      eligible: claimed.length,
      sent: true,
      batchId,
      metaHttpStatus: delivery.httpStatus,
      metaResponse: delivery.result,
      metaMessageId: delivery.messageId,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown reminder error";
    await db
      .from("reminder_logs")
      .update({
        sent_at: now.toISOString(),
        delivery_status: "FAILED",
        delivery_result: { error: message },
      })
      .eq("reminder_batch_id", batchId);
    throw error;
  }
}

export async function previewReminderDigest(now = new Date()) {
  await wakeExpiredSnoozes(now);
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("conversations")
    .select("*, contact:contacts(*)")
    .eq("business_id", DEMO_BUSINESS_ID)
    .eq("status", "PENDING")
    .order("last_customer_message_at", { ascending: true });
  if (error) throw new Error(`Could not load conversations: ${error.message}`);
  return buildReminderDigest(
    data as unknown as ConversationWithContact[],
    process.env.APP_URL || "http://localhost:3000",
    now,
  );
}
