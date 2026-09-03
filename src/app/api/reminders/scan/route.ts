import { errorMessage, jsonError, noStoreJson } from "@/lib/http";
import { scanAndSendReminders } from "@/services/reminders";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function POST(request: Request) {
  if (!authorized(request)) return jsonError("Unauthorized", 401);
  try {
    return noStoreJson(await scanAndSendReminders());
  } catch (error) {
    console.error("Reminder scan failed", error);
    return jsonError(errorMessage(error));
  }
}
