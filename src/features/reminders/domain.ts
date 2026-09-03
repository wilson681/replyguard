import { formatWaitingTime, isWithinWorkingHours } from "@/lib/time";
import type {
  ConversationWithContact,
  ReminderSettings,
} from "@/types/database";

export function createReminderDedupeKey(
  conversation: Pick<ConversationWithContact, "id" | "last_customer_message_at">,
  existingKeys: string[],
) {
  const prefix = `${conversation.id}:${conversation.last_customer_message_at || "missing"}:`;
  const sequence = existingKeys.filter((key) => key.startsWith(prefix)).length;
  return `${prefix}${sequence}`;
}

export interface EligibilityResult {
  eligible: boolean;
  reason:
    | "eligible"
    | "handled"
    | "snoozed"
    | "too_soon"
    | "outside_working_hours"
    | "repeat_too_soon"
    | "missing_customer_message";
}

export function calculateReminderEligibility({
  conversation,
  settings,
  lastSuccessfulReminderAt,
  now = new Date(),
}: {
  conversation: Pick<
    ConversationWithContact,
    "status" | "last_customer_message_at" | "snoozed_until"
  >;
  settings: ReminderSettings;
  lastSuccessfulReminderAt?: string | null;
  now?: Date;
}): EligibilityResult {
  const isExpiredSnooze =
    conversation.status === "SNOOZED" &&
    !!conversation.snoozed_until &&
    new Date(conversation.snoozed_until) <= now;

  if (conversation.status !== "PENDING" && !isExpiredSnooze) {
    return {
      eligible: false,
      reason: conversation.status === "SNOOZED" ? "snoozed" : "handled",
    };
  }
  if (
    conversation.snoozed_until &&
    new Date(conversation.snoozed_until) > now
  ) {
    return { eligible: false, reason: "snoozed" };
  }
  if (!conversation.last_customer_message_at) {
    return { eligible: false, reason: "missing_customer_message" };
  }
  if (!isWithinWorkingHours(now, settings)) {
    return { eligible: false, reason: "outside_working_hours" };
  }

  const ageMinutes =
    (now.getTime() - new Date(conversation.last_customer_message_at).getTime()) /
    60_000;
  if (ageMinutes < settings.first_reminder_minutes) {
    return { eligible: false, reason: "too_soon" };
  }

  if (lastSuccessfulReminderAt) {
    const sinceLast =
      (now.getTime() - new Date(lastSuccessfulReminderAt).getTime()) / 60_000;
    if (sinceLast < settings.repeat_reminder_minutes) {
      return { eligible: false, reason: "repeat_too_soon" };
    }
  }
  return { eligible: true, reason: "eligible" };
}

function displayName(conversation: ConversationWithContact) {
  return conversation.contact.name?.trim() || conversation.contact.phone;
}

export function buildReminderDigest(
  conversations: ConversationWithContact[],
  appUrl: string,
  now = new Date(),
) {
  const sorted = [...conversations].sort(
    (a, b) =>
      new Date(a.last_customer_message_at ?? 0).getTime() -
      new Date(b.last_customer_message_at ?? 0).getTime(),
  );
  const count = sorted.length;
  const lines = [
    "🔔 ReplyGuard",
    "",
    `${count} conversation${count === 1 ? "" : "s"} still need${count === 1 ? "s" : ""} attention.`,
  ];

  if (count > 1) {
    lines.push(
      "",
      `Oldest waiting: ${formatWaitingTime(sorted[0]?.last_customer_message_at ?? null, now)}`,
      "",
    );
  } else {
    lines.push("");
  }

  sorted.slice(0, 3).forEach((conversation) => {
    lines.push(
      `${displayName(conversation)} — waiting ${formatWaitingTime(conversation.last_customer_message_at, now)}`,
    );
    if (count === 1 && conversation.last_message_preview) {
      lines.push(`“${conversation.last_message_preview.slice(0, 180)}”`);
    }
  });
  if (count > 3) lines.push(`+${count - 3} more`);
  lines.push("", "View Pending:", `${appUrl.replace(/\/$/, "")}/pending`);
  return lines.join("\n");
}
