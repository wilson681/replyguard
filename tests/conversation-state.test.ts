import { beforeEach, describe, expect, it } from "vitest";

import {
  markNoReplyNeeded,
  processInboundMessage,
  processOutboundMessage,
  snoozeConversation,
  type ConversationStore,
} from "@/services/conversations";
import type { Contact, Conversation, Message } from "@/types/database";

class MemoryStore implements ConversationStore {
  contacts: Contact[] = [];
  conversations: Conversation[] = [];
  messages: Message[] = [];
  private sequence = 0;

  private id(prefix: string) {
    this.sequence += 1;
    return `${prefix}-${this.sequence}`;
  }

  async findMessageByWhatsAppId(id: string) {
    return this.messages.find((message) => message.whatsapp_message_id === id) || null;
  }

  async upsertContact(input: {
    businessId: string;
    waId: string;
    phone: string;
    name?: string | null;
  }) {
    const existing = this.contacts.find(
      (contact) => contact.business_id === input.businessId && contact.wa_id === input.waId,
    );
    if (existing) {
      existing.phone = input.phone;
      if (input.name) existing.name = input.name;
      return existing;
    }
    const now = new Date().toISOString();
    const contact: Contact = {
      id: this.id("contact"),
      business_id: input.businessId,
      wa_id: input.waId,
      phone: input.phone,
      name: input.name || null,
      created_at: now,
      updated_at: now,
    };
    this.contacts.push(contact);
    return contact;
  }

  async findConversation(businessId: string, contactId: string) {
    return (
      this.conversations.find(
        (conversation) =>
          conversation.business_id === businessId && conversation.contact_id === contactId,
      ) || null
    );
  }

  async createConversation(input: { businessId: string; contactId: string }) {
    const now = new Date().toISOString();
    const conversation: Conversation = {
      id: this.id("conversation"),
      business_id: input.businessId,
      contact_id: input.contactId,
      status: "PENDING",
      last_customer_message_at: null,
      last_business_message_at: null,
      last_message_at: null,
      last_message_preview: null,
      snoozed_until: null,
      handled_at: null,
      created_at: now,
      updated_at: now,
    };
    this.conversations.push(conversation);
    return conversation;
  }

  async insertMessage(input: Omit<Message, "id" | "created_at">) {
    if (
      input.whatsapp_message_id &&
      this.messages.some(
        (message) => message.whatsapp_message_id === input.whatsapp_message_id,
      )
    ) {
      throw new Error("duplicate key [23505]");
    }
    const message: Message = {
      ...input,
      id: this.id("message"),
      created_at: new Date().toISOString(),
    };
    this.messages.push(message);
    return message;
  }

  async updateConversation(id: string, update: Partial<Conversation>) {
    const conversation = this.conversations.find((item) => item.id === id);
    if (!conversation) throw new Error("conversation missing");
    Object.assign(conversation, update, { updated_at: new Date().toISOString() });
    return conversation;
  }

  async getConversation(id: string) {
    return this.conversations.find((conversation) => conversation.id === id) || null;
  }
}

const inbound = (id: string, message = "Hi boss") => ({
  whatsappMessageId: id,
  waId: "60123456789",
  phone: "60123456789",
  contactName: "Jason Lim",
  timestamp: new Date("2026-09-03T04:00:00.000Z"),
  messageType: "text",
  text: message,
  preview: message,
});

describe("conversation state service", () => {
  let store: MemoryStore;
  beforeEach(() => {
    store = new MemoryStore();
  });

  it("sets a new inbound conversation to PENDING", async () => {
    const result = await processInboundMessage(inbound("wamid.1"), store);
    expect(result.conversation?.status).toBe("PENDING");
    expect(store.messages).toHaveLength(1);
  });

  it("groups multiple messages from one contact into one conversation", async () => {
    await processInboundMessage(inbound("wamid.1"), store);
    await processInboundMessage(
      { ...inbound("wamid.2", "Still available?"), timestamp: new Date("2026-09-03T04:01:00Z") },
      store,
    );
    expect(store.conversations).toHaveLength(1);
    expect(store.messages).toHaveLength(2);
    expect(store.conversations[0].last_message_preview).toBe("Still available?");
  });

  it("resets REPLIED to PENDING when the customer messages again", async () => {
    await processInboundMessage(inbound("wamid.1"), store);
    await processOutboundMessage(
      {
        whatsappMessageId: "wamid.out.1",
        waId: "60123456789",
        phone: "60123456789",
        timestamp: new Date("2026-09-03T04:02:00Z"),
        text: "Yes, it is",
        preview: "Yes, it is",
      },
      store,
    );
    expect(store.conversations[0].status).toBe("REPLIED");
    await processInboundMessage(
      { ...inbound("wamid.2", "How much monthly?"), timestamp: new Date("2026-09-03T04:03:00Z") },
      store,
    );
    expect(store.conversations[0].status).toBe("PENDING");
  });

  it("marks No Reply Needed and resets it on the next customer message", async () => {
    const result = await processInboundMessage(inbound("wamid.1"), store);
    await markNoReplyNeeded(result.conversation!.id, store);
    expect(store.conversations[0].status).toBe("NO_REPLY_NEEDED");
    await processInboundMessage(
      { ...inbound("wamid.2"), timestamp: new Date("2026-09-03T04:04:00Z") },
      store,
    );
    expect(store.conversations[0].status).toBe("PENDING");
    expect(store.conversations[0].handled_at).toBeNull();
  });

  it("snoozes a conversation but a new message immediately resets it", async () => {
    const result = await processInboundMessage(inbound("wamid.1"), store);
    await snoozeConversation(result.conversation!.id, new Date(Date.now() + 3_600_000), store);
    expect(store.conversations[0].status).toBe("SNOOZED");
    await processInboundMessage(
      { ...inbound("wamid.2"), timestamp: new Date("2026-09-03T04:05:00Z") },
      store,
    );
    expect(store.conversations[0].status).toBe("PENDING");
    expect(store.conversations[0].snoozed_until).toBeNull();
  });

  it("deduplicates retried WhatsApp messages", async () => {
    const first = await processInboundMessage(inbound("wamid.1"), store);
    const retry = await processInboundMessage(inbound("wamid.1"), store);
    expect(first.duplicate).toBe(false);
    expect(retry.duplicate).toBe(true);
    expect(store.messages).toHaveLength(1);
    expect(store.conversations).toHaveLength(1);
  });

  it("stores non-text messages without crashing", async () => {
    await processInboundMessage(
      { ...inbound("wamid.image"), messageType: "image", text: null, preview: "Image" },
      store,
    );
    expect(store.messages[0].message_type).toBe("image");
    expect(store.conversations[0].last_message_preview).toBe("Image");
  });
});
