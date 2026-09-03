import "server-only";

import { DEMO_BUSINESS_ID } from "@/lib/constants";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { startOfTodayIso } from "@/lib/time";
import type {
  Business,
  ConversationDetail,
  ConversationWithContact,
  DashboardPayload,
  HistoryPayload,
  ReminderSettings,
  SettingsPayload,
} from "@/types/database";

function databaseError(message: string, error: { message: string } | null): never {
  throw new Error(`${message}: ${error?.message || "Unknown database error"}`);
}

export async function wakeExpiredSnoozes(now = new Date()) {
  const db = getSupabaseAdmin();
  const { error } = await db
    .from("conversations")
    .update({ status: "PENDING", snoozed_until: null })
    .eq("business_id", DEMO_BUSINESS_ID)
    .eq("status", "SNOOZED")
    .lte("snoozed_until", now.toISOString());
  if (error) databaseError("Could not wake snoozed conversations", error);
}

export async function getDashboardData(): Promise<DashboardPayload> {
  await wakeExpiredSnoozes();
  const db = getSupabaseAdmin();
  const [{ data: business, error: businessError }, pending, handled] =
    await Promise.all([
      db.from("businesses").select("*").eq("id", DEMO_BUSINESS_ID).single(),
      db
        .from("conversations")
        .select("*, contact:contacts(*)")
        .eq("business_id", DEMO_BUSINESS_ID)
        .eq("status", "PENDING")
        .order("last_customer_message_at", { ascending: true }),
      db
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .eq("business_id", DEMO_BUSINESS_ID)
        .in("status", ["REPLIED", "NO_REPLY_NEEDED"])
        .gte("handled_at", startOfTodayIso(new Date())),
    ]);
  if (businessError) databaseError("Could not load business", businessError);
  if (pending.error) databaseError("Could not load pending conversations", pending.error);
  if (handled.error) databaseError("Could not load today's activity", handled.error);

  const conversations = pending.data as unknown as ConversationWithContact[];
  return {
    business: business as Business,
    conversations,
    summary: {
      needsAttention: conversations.length,
      oldestWaitingAt: conversations[0]?.last_customer_message_at ?? null,
      handledToday: handled.count || 0,
    },
  };
}

export async function getHistoryData(): Promise<HistoryPayload> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("conversations")
    .select("*, contact:contacts(*)")
    .eq("business_id", DEMO_BUSINESS_ID)
    .in("status", ["REPLIED", "NO_REPLY_NEEDED"])
    .order("handled_at", { ascending: false });
  if (error) databaseError("Could not load history", error);
  return { conversations: data as unknown as ConversationWithContact[] };
}

export async function getConversationDetail(id: string): Promise<ConversationDetail> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("conversations")
    .select("*, contact:contacts(*), messages(*)")
    .eq("business_id", DEMO_BUSINESS_ID)
    .eq("id", id)
    .order("sent_at", { referencedTable: "messages", ascending: true })
    .single();
  if (error) databaseError("Could not load conversation", error);
  return data as unknown as ConversationDetail;
}

export async function getSettingsData(): Promise<SettingsPayload> {
  const db = getSupabaseAdmin();
  const [businessResult, settingsResult] = await Promise.all([
    db.from("businesses").select("*").eq("id", DEMO_BUSINESS_ID).single(),
    db
      .from("reminder_settings")
      .select("*")
      .eq("business_id", DEMO_BUSINESS_ID)
      .single(),
  ]);
  if (businessResult.error)
    databaseError("Could not load WhatsApp connection", businessResult.error);
  if (settingsResult.error)
    databaseError("Could not load reminder settings", settingsResult.error);
  return {
    business: businessResult.data as Business,
    settings: settingsResult.data as ReminderSettings,
    demoMode: process.env.DEMO_MODE === "true",
    recipientFromEnvironment: Boolean(process.env.WHATSAPP_REMINDER_RECIPIENT),
  };
}

export async function updateSettings(
  update: Pick<
    ReminderSettings,
    | "first_reminder_minutes"
    | "repeat_reminder_minutes"
    | "work_start"
    | "work_end"
    | "timezone"
    | "weekend_enabled"
    | "reminder_recipient"
  >,
) {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("reminder_settings")
    .update(update)
    .eq("business_id", DEMO_BUSINESS_ID)
    .select("*")
    .single();
  if (error) databaseError("Could not save reminder settings", error);
  return data as ReminderSettings;
}
