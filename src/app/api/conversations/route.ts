import { errorMessage, jsonError, noStoreJson } from "@/lib/http";
import {
  getConversationDetail,
  getDashboardData,
  getHistoryData,
} from "@/services/dashboard";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (id) return noStoreJson(await getConversationDetail(id));
    const scope = url.searchParams.get("scope") || "pending";
    if (scope === "history") return noStoreJson(await getHistoryData());
    if (scope !== "pending") return jsonError("Unknown conversation scope.", 400);
    return noStoreJson(await getDashboardData());
  } catch (error) {
    console.error("Conversation API failed", error);
    return jsonError(errorMessage(error));
  }
}
