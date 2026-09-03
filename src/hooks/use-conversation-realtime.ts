"use client";

import { useEffect } from "react";

import { getSupabaseBrowser } from "@/lib/supabase/browser";

export function useConversationRealtime(onChange: () => void) {
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel("replyguard-conversation-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => {
          if (timeout) clearTimeout(timeout);
          timeout = setTimeout(onChange, 120);
        },
      )
      .subscribe();

    return () => {
      if (timeout) clearTimeout(timeout);
      void supabase.removeChannel(channel);
    };
  }, [onChange]);
}
