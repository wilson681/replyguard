import { z } from "zod";

import { errorMessage, jsonError, noStoreJson } from "@/lib/http";
import { getSettingsData, updateSettings } from "@/services/dashboard";

const settingsSchema = z.object({
  first_reminder_minutes: z.number().int().min(1).max(10_080),
  repeat_reminder_minutes: z.number().int().min(1).max(10_080),
  work_start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/),
  work_end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/),
  timezone: z.string().min(1).max(100),
  weekend_enabled: z.boolean(),
  reminder_recipient: z.string().max(32).nullable(),
});

export async function GET() {
  try {
    return noStoreJson(await getSettingsData());
  } catch (error) {
    console.error("Settings API failed", error);
    return jsonError(errorMessage(error));
  }
}

export async function PUT(request: Request) {
  try {
    const parsed = settingsSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check the settings values.", 400);
    return noStoreJson({ settings: await updateSettings(parsed.data) });
  } catch (error) {
    console.error("Settings update failed", error);
    return jsonError(errorMessage(error));
  }
}
