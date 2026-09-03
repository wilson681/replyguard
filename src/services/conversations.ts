import "server-only";

import { DEMO_BUSINESS_ID } from "@/lib/constants";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  Contact,
  Conversation,
  ConversationStatus,
  Message,
} from "@/types/database";
import type {
  InboundMessageInput,
  OutboundMessageInput,
} from "@/types/whatsapp";

type ConversationUpdate = Partial<
  Pick<
    Conversation,
    | "status"
    | "last_customer_message_at"
    | "last_business_message_at"
    | "last_message_at"
    | "last_message_preview"
    | "snoozed_until"
    | "handled_at"
  >
>;

export interface ConversationStore {
  findMessageByWhatsAppId(id: string): Promise<Message | null>;
  upsertContact(input: {
    businessId: string;
    waId: string;
    phone: string;
    name?: string | null;
  }): Promise<Contact>;
  findConversation(businessId: string, contactId: string): Promise<Conversation | null>;
  createConversation(input: {
    businessId: string;
    contactId: string;
  }): Promise<Conversation>;
  insertMessage(input: Omit<Message, "id" | "created_at">): Promise<Message>;
  updateConversation(id: string, update: ConversationUpdate): Promise<Conversation>;
  getConversation(id: string): Promise<Conversation | null>;
}

function isUniqueViolation(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "23505",
  );
}

function fail(context: string, error: unknown): never {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "Unknown database error";
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : null;
  throw new Error(`${context}: ${message}${code ? ` [${code}]` : ""}`);
}

export class SupabaseConversationStore implements ConversationStore {
  private readonly db = getSupabaseAdmin();

  async findMessageByWhatsAppId(id: string) {
    const { data, error } = await this.db
      .from("messages")
      .select("*")
      .eq("whatsapp_message_id", id)
      .maybeSingle();
    if (error) fail("Could not check message idempotency", error);
    return data as Message | null;
  }

  async upsertContact(input: {
    businessId: string;
    waId: string;
    phone: string;
    name?: string | null;
  }) {
    const { data: existing, error: lookupError } = await this.db
      .from("contacts")
      .select("*")
      .eq("business_id", input.businessId)
      .eq("wa_id", input.waId)
      .maybeSingle();
    if (lookupError) fail("Could not find contact", lookupError);

    if (existing) {
      const { data, error } = await this.db
        .from("contacts")
        .update({
          phone: input.phone,
          ...(input.name ? { name: input.name } : {}),
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) fail("Could not update contact", error);
      return data as Contact;
    }

    const { data, error } = await this.db
      .from("contacts")
      .insert({
        business_id: input.businessId,
        wa_id: input.waId,
        phone: input.phone,
        name: input.name || null,
      })
      .select("*")
      .single();
    if (!error) return data as Contact;
    if (!isUniqueViolation(error)) fail("Could not create contact", error);

    const { data: raced, error: raceError } = await this.db
      .from("contacts")
      .select("*")
      .eq("business_id", input.businessId)
      .eq("wa_id", input.waId)
      .single();
    if (raceError) fail("Could not recover concurrent contact", raceError);
    return raced as Contact;
  }

  async findConversation(businessId: string, contactId: string) {
    const { data, error } = await this.db
      .from("conversations")
      .select("*")
      .eq("business_id", businessId)
      .eq("contact_id", contactId)
      .maybeSingle();
    if (error) fail("Could not find conversation", error);
    return data as Conversation | null;
  }

  async createConversation(input: { businessId: string; contactId: string }) {
    const { data, error } = await this.db
      .from("conversations")
      .insert({
        business_id: input.businessId,
        contact_id: input.contactId,
        status: "PENDING",
      })
      .select("*")
      .single();
    if (!error) return data as Conversation;
    if (!isUniqueViolation(error)) fail("Could not create conversation", error);

    const raced = await this.findConversation(input.businessId, input.contactId);
    if (!raced) throw new Error("Could not recover concurrent conversation.");
    return raced;
  }

  async insertMessage(input: Omit<Message, "id" | "created_at">) {
    const { data, error } = await this.db
      .from("messages")
      .insert(input)
      .select("*")
      .single();
    if (error) fail("Could not store message", error);
    return data as Message;
  }

  async updateConversation(id: string, update: ConversationUpdate) {
    const { data, error } = await this.db
      .from("conversations")
      .update(update)
      .eq("id", id)
      .select("*")
      .single();
    if (error) fail("Could not update conversation", error);
    return data as Conversation;
  }

  async getConversation(id: string) {
    const { data, error } = await this.db
      .from("conversations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) fail("Could not find conversation", error);
    return data as Conversation | null;
  }
}

export async function processInboundMessage(
  input: InboundMessageInput,
  store: ConversationStore = new SupabaseConversationStore(),
) {
  const duplicate = await store.findMessageByWhatsAppId(input.whatsappMessageId);
  if (duplicate) {
    const conversation = await store.getConversation(duplicate.conversation_id);
    return { conversation, message: duplicate, duplicate: true };
  }

  const contact = await store.upsertContact({
    businessId: DEMO_BUSINESS_ID,
    waId: input.waId,
    phone: input.phone,
    name: input.contactName,
  });
  let conversation = await store.findConversation(DEMO_BUSINESS_ID, contact.id);
  if (!conversation) {
    conversation = await store.createConversation({
      businessId: DEMO_BUSINESS_ID,
      contactId: contact.id,
    });
  }

  let message: Message;
  try {
    message = await store.insertMessage({
      conversation_id: conversation.id,
      whatsapp_message_id: input.whatsappMessageId,
      direction: "INBOUND",
      message_type: input.messageType,
      text: input.text,
      sent_at: input.timestamp.toISOString(),
    });
  } catch (error) {
    if (!isUniqueViolation(error) && !String(error).includes("23505")) throw error;
    const raced = await store.findMessageByWhatsAppId(input.whatsappMessageId);
    if (!raced) throw error;
    return { conversation, message: raced, duplicate: true };
  }

  const isNewest =
    !conversation.last_customer_message_at ||
    input.timestamp >= new Date(conversation.last_customer_message_at);
  if (isNewest) {
    conversation = await store.updateConversation(conversation.id, {
      status: "PENDING",
      last_customer_message_at: input.timestamp.toISOString(),
      last_message_at: input.timestamp.toISOString(),
      last_message_preview: input.preview,
      snoozed_until: null,
      handled_at: null,
    });
  }

  return { conversation, message, duplicate: false };
}

export async function processOutboundMessage(
  input: OutboundMessageInput,
  store: ConversationStore = new SupabaseConversationStore(),
) {
  if (input.whatsappMessageId) {
    const duplicate = await store.findMessageByWhatsAppId(input.whatsappMessageId);
    if (duplicate) {
      return {
        conversation: await store.getConversation(duplicate.conversation_id),
        message: duplicate,
        duplicate: true,
      };
    }
  }

  const contact = await store.upsertContact({
    businessId: DEMO_BUSINESS_ID,
    waId: input.waId,
    phone: input.phone,
  });
  let conversation = await store.findConversation(DEMO_BUSINESS_ID, contact.id);
  if (!conversation) {
    conversation = await store.createConversation({
      businessId: DEMO_BUSINESS_ID,
      contactId: contact.id,
    });
  }

  const message = await store.insertMessage({
    conversation_id: conversation.id,
    whatsapp_message_id: input.whatsappMessageId || null,
    direction: "OUTBOUND",
    message_type: input.messageType || "text",
    text: input.text,
    sent_at: input.timestamp.toISOString(),
  });

  const laterThanCustomer =
    !conversation.last_customer_message_at ||
    input.timestamp > new Date(conversation.last_customer_message_at);
  conversation = await store.updateConversation(conversation.id, {
    last_business_message_at: input.timestamp.toISOString(),
    last_message_at: input.timestamp.toISOString(),
    last_message_preview: input.preview,
    ...(laterThanCustomer
      ? {
          status: "REPLIED" as ConversationStatus,
          handled_at: input.timestamp.toISOString(),
          snoozed_until: null,
        }
      : {}),
  });
  return { conversation, message, duplicate: false };
}

export async function markNoReplyNeeded(
  conversationId: string,
  store: ConversationStore = new SupabaseConversationStore(),
) {
  return store.updateConversation(conversationId, {
    status: "NO_REPLY_NEEDED",
    handled_at: new Date().toISOString(),
    snoozed_until: null,
  });
}

export async function snoozeConversation(
  conversationId: string,
  until: Date,
  store: ConversationStore = new SupabaseConversationStore(),
) {
  if (until <= new Date()) throw new Error("Snooze time must be in the future.");
  return store.updateConversation(conversationId, {
    status: "SNOOZED",
    snoozed_until: until.toISOString(),
    handled_at: null,
  });
}
