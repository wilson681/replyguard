"use client";

import { useEffect, useRef } from "react";

import { getSupabaseBrowser } from "@/lib/supabase/browser";
import type { Message } from "@/types/database";

export function useConversationRealtime(
  onChange: () => void,
  options: {
    onMessageInsert?: (message: Message) => void;
    onReconnect?: () => void;
  } = {},
) {
  const { onMessageInsert, onReconnect } = options;
  const callbacks = useRef({ onChange, onMessageInsert, onReconnect });

  useEffect(() => {
    callbacks.current = { onChange, onMessageInsert, onReconnect };
  }, [onChange, onMessageInsert, onReconnect]);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    let changeTimeout: ReturnType<typeof setTimeout> | null = null;
    let connectedOnce = false;
    let disconnected = false;
    let disposed = false;

    function scheduleChange() {
      if (changeTimeout) clearTimeout(changeTimeout);
      changeTimeout = setTimeout(() => callbacks.current.onChange(), 120);
    }

    function handleConversationChange() {
      scheduleChange();
    }

    const channel = supabase
      .channel(`replyguard-dashboard-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversations" },
        handleConversationChange,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversations" },
        handleConversationChange,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "conversations" },
        handleConversationChange,
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          callbacks.current.onMessageInsert?.(payload.new as Message);
          scheduleChange();
        },
      )
      .subscribe((status) => {
        if (disposed) return;
        if (status === "SUBSCRIBED") {
          scheduleChange();
          if (connectedOnce && disconnected) callbacks.current.onReconnect?.();
          connectedOnce = true;
          disconnected = false;
          return;
        }
        if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          disconnected = true;
        }
      });

    return () => {
      disposed = true;
      if (changeTimeout) clearTimeout(changeTimeout);
      void supabase.removeChannel(channel);
    };
  }, []);
}
