import { describe, expect, it } from "vitest";

import { parseMetaWebhook } from "@/services/whatsapp";
import type { MetaWebhookPayload } from "@/types/whatsapp";

function payload(value: Record<string, unknown>): MetaWebhookPayload {
  return {
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value }] }],
  } as MetaWebhookPayload;
}

describe("Meta webhook parsing", () => {
  it("does not treat a delivery status as a customer message", () => {
    const parsed = parseMetaWebhook(
      payload({ statuses: [{ id: "wamid.out", status: "delivered" }] }),
    );
    expect(parsed.messages).toHaveLength(0);
    expect(parsed.statuses).toEqual([
      expect.objectContaining({ id: "wamid.out", status: "DELIVERED" }),
    ]);
  });

  it("uses a safe preview for non-text messages", () => {
    const parsed = parseMetaWebhook(
      payload({
        contacts: [{ wa_id: "60123456789", profile: { name: "Jason Lim" } }],
        messages: [
          {
            id: "wamid.image",
            from: "60123456789",
            timestamp: "1788408000",
            type: "image",
            image: { id: "media-id" },
          },
        ],
      }),
    );
    expect(parsed.messages[0]).toMatchObject({
      messageType: "image",
      preview: "Image",
      text: null,
      contactName: "Jason Lim",
    });
  });
});
