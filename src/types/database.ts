export type ConversationStatus =
  | "PENDING"
  | "REPLIED"
  | "NO_REPLY_NEEDED"
  | "SNOOZED";

export type MessageDirection = "INBOUND" | "OUTBOUND";

export type DeliveryStatus =
  | "PROCESSING"
  | "SENT"
  | "DELIVERED"
  | "READ"
  | "FAILED";

export interface Business {
  id: string;
  name: string;
  timezone: string;
  whatsapp_phone_number_id: string | null;
  whatsapp_business_account_id: string | null;
  last_webhook_at: string | null;
  webhook_status: "WAITING" | "HEALTHY" | "ERROR";
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  business_id: string;
  wa_id: string;
  phone: string;
  name: string | null;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  business_id: string;
  contact_id: string;
  status: ConversationStatus;
  last_customer_message_at: string | null;
  last_business_message_at: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  snoozed_until: string | null;
  handled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  whatsapp_message_id: string | null;
  direction: MessageDirection;
  message_type: string;
  text: string | null;
  sent_at: string;
  created_at: string;
}

export interface ReminderSettings {
  id: string;
  business_id: string;
  first_reminder_minutes: number;
  repeat_reminder_minutes: number;
  work_start: string;
  work_end: string;
  timezone: string;
  weekend_enabled: boolean;
  reminder_recipient: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationWithContact extends Conversation {
  contact: Contact;
}

export interface ConversationDetail extends ConversationWithContact {
  messages: Message[];
}

export interface DashboardSummary {
  needsAttention: number;
  oldestWaitingAt: string | null;
  handledToday: number;
}

export interface DashboardPayload {
  conversations: ConversationWithContact[];
  summary: DashboardSummary;
  business: Business;
}

export interface HistoryPayload {
  conversations: ConversationWithContact[];
}

export interface SettingsPayload {
  business: Business;
  settings: ReminderSettings;
  demoMode: boolean;
  recipientFromEnvironment: boolean;
}
