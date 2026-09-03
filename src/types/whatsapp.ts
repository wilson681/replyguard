export interface InboundMessageInput {
  whatsappMessageId: string;
  waId: string;
  phone: string;
  contactName?: string | null;
  timestamp: Date;
  messageType: string;
  text: string | null;
  preview: string;
}

export interface OutboundMessageInput {
  whatsappMessageId?: string | null;
  waId: string;
  phone: string;
  timestamp: Date;
  messageType?: string;
  text: string | null;
  preview: string;
}

export interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: {
          display_phone_number?: string;
          phone_number_id?: string;
        };
        contacts?: Array<{
          profile?: { name?: string };
          wa_id?: string;
        }>;
        messages?: Array<Record<string, unknown>>;
        statuses?: Array<Record<string, unknown>>;
        errors?: Array<Record<string, unknown>>;
      };
    }>;
  }>;
}
