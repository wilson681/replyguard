import { z } from "zod";

import { errorMessage, jsonError, noStoreJson } from "@/lib/http";
import {
  markNoReplyNeeded,
  snoozeConversation,
} from "@/services/conversations";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("NO_REPLY_NEEDED") }),
  z.object({
    action: z.literal("SNOOZE"),
    until: z.string().datetime(),
  }),
]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("That action is not valid.", 400);
    const conversation =
      parsed.data.action === "NO_REPLY_NEEDED"
        ? await markNoReplyNeeded(id)
        : await snoozeConversation(id, new Date(parsed.data.until));
    return noStoreJson({ conversation });
  } catch (error) {
    console.error("Conversation action failed", error);
    return jsonError(errorMessage(error));
  }
}
