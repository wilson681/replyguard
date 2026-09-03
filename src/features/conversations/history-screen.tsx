"use client";

import { Check, CheckCircle2, MessageSquareReply } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, ErrorState, PageSkeleton } from "@/components/page-state";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiData } from "@/hooks/use-api-data";
import { useConversationRealtime } from "@/hooks/use-conversation-realtime";
import { cn } from "@/lib/utils";
import type { ConversationStatus, HistoryPayload } from "@/types/database";

type Filter = "ALL" | Extract<ConversationStatus, "REPLIED" | "NO_REPLY_NEEDED">;

function getGroup(value: string | null) {
  if (!value) return "Earlier";
  const date = new Date(value);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (date >= today) return "Today";
  if (date >= yesterday) return "Yesterday";
  return "Earlier";
}

function initials(name: string | null, phone: string) {
  return (name || phone.slice(-4))
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function HistoryScreen() {
  const { data, error, loading, refresh } = useApiData<HistoryPayload>(
    "/api/conversations?scope=history",
  );
  const [filter, setFilter] = useState<Filter>("ALL");
  useConversationRealtime(refresh);

  const groups = useMemo(() => {
    const filtered = (data?.conversations || []).filter(
      (item) => filter === "ALL" || item.status === filter,
    );
    return ["Today", "Yesterday", "Earlier"]
      .map((label) => ({
        label,
        conversations: filtered.filter((item) => getGroup(item.handled_at) === label),
      }))
      .filter((group) => group.conversations.length);
  }, [data, filter]);

  if (loading) return <PageSkeleton />;
  if (error || !data) return <ErrorState retry={refresh} />;

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">Conversation history</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Handled conversations</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">A simple record of the follow-ups you&apos;ve cleared.</p>
        </div>
        <div
          className="grid h-11 w-full grid-cols-3 items-center rounded-lg bg-secondary p-1 sm:w-auto"
          role="group"
          aria-label="Filter handled conversations"
        >
          {([
            ["ALL", "All"],
            ["REPLIED", "Replied"],
            ["NO_REPLY_NEEDED", "No reply"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={filter === value}
              className={cn(
                "min-h-9 rounded-md px-3 text-xs text-muted-foreground shadow-none hover:bg-background/65 hover:text-foreground sm:text-sm",
                filter === value && "bg-background text-foreground shadow-sm hover:bg-background",
              )}
              onClick={() => setFilter(value as Filter)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {!groups.length ? (
        <EmptyState />
      ) : (
        <div className="space-y-7">
          {groups.map((group) => (
            <section key={group.label} aria-labelledby={`history-${group.label.toLowerCase()}`}>
              <h2 id={`history-${group.label.toLowerCase()}`} className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                {group.label}
              </h2>
              <div className="overflow-hidden rounded-2xl border bg-card surface-shadow">
                {group.conversations.map((conversation, index) => {
                  const replied = conversation.status === "REPLIED";
                  const Icon = replied ? MessageSquareReply : Check;
                  const handledAt = conversation.handled_at ? new Date(conversation.handled_at) : null;
                  return (
                    <div
                      key={conversation.id}
                      className={`flex items-center gap-3 px-4 py-4 sm:px-5 ${index ? "border-t" : ""}`}
                    >
                      <Avatar className="size-10 shrink-0 border">
                        <AvatarFallback className="bg-secondary text-xs font-semibold">
                          {initials(conversation.contact.name, conversation.contact.phone)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold sm:text-[15px]">
                          {conversation.contact.name || conversation.contact.phone}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {conversation.last_message_preview || "Conversation handled"}
                        </p>
                      </div>
                      <Badge variant="outline" className="hidden gap-1.5 rounded-full font-medium sm:flex">
                        <Icon className="size-3" />
                        {replied ? "Replied" : "No reply needed"}
                      </Badge>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                          {handledAt
                            ? new Intl.DateTimeFormat("en-MY", { hour: "numeric", minute: "2-digit" }).format(handledAt)
                            : "—"}
                        </p>
                        <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-emerald-700 sm:hidden">
                          <CheckCircle2 className="size-3" /> Handled
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
