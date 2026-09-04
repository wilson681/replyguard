import { describe, expect, it } from "vitest";

import {
  buildReminderDigest,
  calculateReminderEligibility,
  createReminderDedupeKey,
} from "@/features/reminders/domain";
import type { ConversationWithContact, ReminderSettings } from "@/types/database";

const now = new Date("2026-09-03T04:00:00.000Z");
const settings: ReminderSettings = {
  id: "settings-1",
  business_id: "business-1",
  first_reminder_minutes: 60,
  repeat_reminder_minutes: 180,
  work_start: "09:00",
  work_end: "19:00",
  timezone: "Asia/Kuala_Lumpur",
  weekend_enabled: false,
  reminder_recipient: "60123456789",
  created_at: now.toISOString(),
  updated_at: now.toISOString(),
};

function conversation(
  id: string,
  name: string,
  overrides: Partial<ConversationWithContact> = {},
): ConversationWithContact {
  return {
    id,
    business_id: "business-1",
    contact_id: `contact-${id}`,
    status: "PENDING",
    last_customer_message_at: "2026-09-03T02:00:00.000Z",
    last_business_message_at: null,
    last_message_at: "2026-09-03T02:00:00.000Z",
    last_message_preview: "Hi boss, car still available?",
    snoozed_until: null,
    handled_at: null,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    contact: {
      id: `contact-${id}`,
      business_id: "business-1",
      wa_id: `6010000000${id}`,
      phone: `6010000000${id}`,
      name,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    },
    ...overrides,
  };
}

describe("reminder eligibility", () => {
  it("excludes No Reply Needed conversations", () => {
    expect(
      calculateReminderEligibility({
        conversation: conversation("1", "Jason", { status: "NO_REPLY_NEEDED" }),
        settings,
        now,
      }),
    ).toMatchObject({ eligible: false, reason: "handled" });
  });

  it("temporarily excludes an active snooze", () => {
    expect(
      calculateReminderEligibility({
        conversation: conversation("1", "Jason", {
          status: "SNOOZED",
          snoozed_until: "2026-09-03T05:00:00.000Z",
        }),
        settings,
        now,
      }),
    ).toMatchObject({ eligible: false, reason: "snoozed" });
  });

  it("makes an expired snooze eligible", () => {
    expect(
      calculateReminderEligibility({
        conversation: conversation("1", "Jason", {
          status: "SNOOZED",
          snoozed_until: "2026-09-03T03:00:00.000Z",
        }),
        settings,
        now,
      }).eligible,
    ).toBe(true);
  });

  it("does not remind outside working hours", () => {
    expect(
      calculateReminderEligibility({
        conversation: conversation("1", "Jason"),
        settings,
        now: new Date("2026-09-03T20:00:00.000Z"),
      }),
    ).toMatchObject({ eligible: false, reason: "outside_working_hours" });
  });

  it("combines multiple overdue conversations into one digest", () => {
    const digest = buildReminderDigest(
      [conversation("1", "Jason"), conversation("2", "Michelle")],
      "https://replyguard.example",
      now,
    );
    expect(digest).toContain("2 conversations still need attention");
    expect(digest).toContain("Jason — waiting 2h");
    expect(digest).toContain("Michelle — waiting 2h");
    expect(digest.match(/🔔 ReplyGuard/g)).toHaveLength(1);
  });

  it("prevents an immediate repeat reminder and keeps a stable claim key", () => {
    const item = conversation("1", "Jason");
    const firstKey = createReminderDedupeKey(item, []);
    const concurrentKey = createReminderDedupeKey(item, []);
    expect(concurrentKey).toBe(firstKey);
    expect(
      calculateReminderEligibility({
        conversation: item,
        settings,
        lastSuccessfulReminderAt: "2026-09-03T03:59:00.000Z",
        now,
      }),
    ).toMatchObject({ eligible: false, reason: "repeat_too_soon" });
  });

  it("allows a repeat once the selected interval has elapsed", () => {
    expect(
      calculateReminderEligibility({
        conversation: conversation("1", "Jason"),
        settings: { ...settings, first_reminder_minutes: 1, repeat_reminder_minutes: 2 },
        lastSuccessfulReminderAt: "2026-09-03T03:58:00.000Z",
        now,
      }),
    ).toMatchObject({ eligible: true, reason: "eligible" });
  });
});
