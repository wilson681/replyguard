"use client";

import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  MessageCircle,
  Timer,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EmptyState, ErrorState, PageSkeleton } from "@/components/page-state";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ConversationActions } from "@/features/conversations/conversation-actions";
import { useApiData } from "@/hooks/use-api-data";
import { useConversationRealtime } from "@/hooks/use-conversation-realtime";
import { useNow } from "@/hooks/use-now";
import { formatWaitingTime, waitUrgency } from "@/lib/time";
import { cn } from "@/lib/utils";
import type {
  ConversationDetail,
  ConversationWithContact,
  DashboardPayload,
} from "@/types/database";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function initials(name: string | null, phone: string) {
  const source = name?.trim() || phone.slice(-4);
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function WaitingTime({ at, now }: { at: string | null; now: Date }) {
  const urgency = waitUrgency(at, now);
  return (
    <span
      className={cn(
        "shrink-0 font-mono text-sm font-semibold tabular-nums",
        urgency === "normal" && "text-muted-foreground",
        urgency === "attention" && "text-amber-700",
        urgency === "high" && "text-orange-700",
      )}
    >
      {formatWaitingTime(at, now)}
    </span>
  );
}

function ConversationRow({
  conversation,
  now,
  active,
  onClick,
}: {
  conversation: ConversationWithContact;
  now: Date;
  active: boolean;
  onClick: () => void;
}) {
  const name = conversation.contact.name || conversation.contact.phone;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group w-full cursor-pointer rounded-xl border border-transparent px-3 py-3.5 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-2 focus-visible:outline-offset-2 active:bg-secondary sm:px-4",
        active && "border-border bg-secondary/75",
      )}
    >
      <div className="flex gap-3">
        <Avatar className="size-10 shrink-0 border bg-card">
          <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
            {initials(conversation.contact.name, conversation.contact.phone)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{name}</p>
            <WaitingTime at={conversation.last_customer_message_at} now={now} />
          </div>
          <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">
            {conversation.last_message_preview || "New WhatsApp message"}
          </p>
        </div>
        <ArrowRight className="mt-1 hidden size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 lg:block" />
      </div>
    </button>
  );
}

function SummaryStrip({ data, now }: { data: DashboardPayload; now: Date }) {
  const items = [
    {
      label: "Needs attention",
      value: String(data.summary.needsAttention),
      icon: MessageCircle,
    },
    {
      label: "Oldest waiting",
      value: formatWaitingTime(data.summary.oldestWaitingAt, now),
      icon: Timer,
    },
    {
      label: "Handled today",
      value: String(data.summary.handledToday),
      icon: CheckCircle2,
    },
  ];
  return (
    <div className="grid grid-cols-3 divide-x overflow-hidden rounded-xl border bg-card surface-shadow">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="min-w-0 px-3 py-3.5 sm:flex sm:items-center sm:gap-3 sm:px-5 sm:py-4">
            <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground sm:grid">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground sm:text-xs sm:normal-case sm:tracking-normal">
                {item.label}
              </p>
              <p className="mt-1 truncate font-mono text-lg font-semibold tabular-nums sm:text-xl">
                {item.value}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ConversationPanel({
  conversation,
  now,
  onHandled,
  onBack,
  compactActions = false,
  realtimeRevision,
}: {
  conversation: ConversationWithContact;
  now: Date;
  onHandled: () => void;
  onBack?: () => void;
  compactActions?: boolean;
  realtimeRevision: number;
}) {
  const { data: detail, loading, refresh } = useApiData<ConversationDetail>(
    `/api/conversations?id=${conversation.id}`,
  );
  const name = conversation.contact.name || conversation.contact.phone;
  const messages = detail?.messages || [];
  const messagesViewportRef = useRef<HTMLDivElement>(null);
  const latestMessageId = messages.at(-1)?.id;

  useEffect(() => {
    if (realtimeRevision) void refresh();
  }, [realtimeRevision, refresh]);

  useEffect(() => {
    const viewport = messagesViewportRef.current;
    if (!viewport || loading) return;
    viewport.scrollTop = viewport.scrollHeight;
  }, [conversation.id, latestMessageId, loading]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {onBack ? (
        <div
          className="flex min-h-16 shrink-0 items-center gap-2 border-b bg-card px-2 pe-4"
          data-mobile-conversation-bar
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 rounded-full"
            onClick={onBack}
            aria-label={`Back to conversations from ${name}`}
          >
            <ChevronLeft className="size-5" />
          </Button>
          <Avatar className="size-9 shrink-0 border">
            <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
              {initials(conversation.contact.name, conversation.contact.phone)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold tracking-[-0.015em]">{name}</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">WhatsApp conversation</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-4 py-5 ps-5 pe-16 sm:ps-6 sm:pe-16 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-11 shrink-0 border">
                <AvatarFallback className="bg-accent text-sm font-semibold text-accent-foreground">
                  {initials(conversation.contact.name, conversation.contact.phone)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold tracking-[-0.015em]">{name}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">+{conversation.contact.phone.replace(/^\+/, "")}</p>
              </div>
            </div>
            <Badge variant="outline" className="gap-1.5 rounded-full border-amber-200 bg-amber-50 font-medium text-amber-800">
              <Clock3 className="size-3" />
              {formatWaitingTime(conversation.last_customer_message_at, now)}
            </Badge>
          </div>
          <Separator />
        </>
      )}
      <div ref={messagesViewportRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Recent messages</p>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-[85%] rounded-2xl" />
            <Skeleton className="ms-auto h-14 w-[62%] rounded-2xl" />
          </div>
        ) : messages.length ? (
          <div className="space-y-3">
            {messages.slice(-8).map((message) => (
              <div
                key={message.id}
                className={cn(
                  "w-fit max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-6",
                  message.direction === "INBOUND"
                    ? "rounded-tl-md bg-secondary text-foreground"
                    : "ms-auto rounded-tr-md bg-primary text-primary-foreground",
                )}
              >
                <p>{message.text || message.message_type.replace(/_/g, " ")}</p>
                <p className={cn("mt-1 text-[10px]", message.direction === "INBOUND" ? "text-muted-foreground" : "text-primary-foreground/65")}>
                  {new Intl.DateTimeFormat("en-MY", { hour: "numeric", minute: "2-digit" }).format(new Date(message.sent_at))}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl rounded-tl-md bg-secondary px-4 py-3 text-sm leading-6">
            {conversation.last_message_preview || "New WhatsApp message"}
          </div>
        )}
      </div>
      <div className={cn("border-t bg-card px-5 py-4 sm:px-6", compactActions && "safe-bottom")}>
        <ConversationActions
          conversationId={conversation.id}
          phone={conversation.contact.phone}
          onHandled={onHandled}
          compact={compactActions}
        />
      </div>
    </div>
  );
}

export function PendingScreen() {
  const { data, setData, error, loading, refresh } = useApiData<DashboardPayload>(
    "/api/conversations?scope=pending",
  );
  const now = useNow();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [detailRevision, setDetailRevision] = useState(0);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeMobileDetail = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) setMobileOpen(false);
    };
    closeMobileDetail(desktop);
    desktop.addEventListener("change", closeMobileDetail);
    return () => desktop.removeEventListener("change", closeMobileDetail);
  }, []);

  const effectiveSelectedId =
    selectedId && data?.conversations.some((item) => item.id === selectedId)
      ? selectedId
      : data?.conversations[0]?.id || null;
  const selected = useMemo(
    () => data?.conversations.find((item) => item.id === effectiveSelectedId) || null,
    [data, effectiveSelectedId],
  );

  useConversationRealtime(refresh, {
    onMessageInsert: (message) => {
      if (message.conversation_id === effectiveSelectedId) {
        setDetailRevision((revision) => revision + 1);
      }
    },
    onReconnect: () => setDetailRevision((revision) => revision + 1),
  });

  const handled = useCallback(() => {
    setMobileOpen(false);
    if (data && effectiveSelectedId) {
      const conversations = data.conversations.filter((item) => item.id !== effectiveSelectedId);
      setData({
        ...data,
        conversations,
        summary: {
          ...data.summary,
          needsAttention: conversations.length,
          oldestWaitingAt: conversations[0]?.last_customer_message_at || null,
          handledToday: data.summary.handledToday + 1,
        },
      });
    }
    setSelectedId(null);
    void refresh();
  }, [data, effectiveSelectedId, refresh, setData]);

  if (loading) return <PageSkeleton />;
  if (error || !data) return <ErrorState retry={refresh} />;

  return (
    <div className="space-y-7 lg:space-y-8">
      <div>
        <p className="text-sm font-medium text-brand">{greeting()}</p>
        <h1 className="mt-2 text-balance text-[28px] font-semibold leading-[1.15] tracking-[-0.04em] sm:text-4xl">
          {data.summary.needsAttention
            ? `${data.summary.needsAttention} conversation${data.summary.needsAttention === 1 ? " needs" : "s need"} attention`
            : "Nothing needs your attention"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground sm:text-base">
          Stay on top of every customer follow-up.
        </p>
      </div>

      <SummaryStrip data={data} now={now} />

      {!data.conversations.length ? (
        <EmptyState />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card surface-shadow lg:grid lg:h-[590px] lg:grid-cols-[minmax(330px,0.92fr)_minmax(440px,1.35fr)]">
          <section className="border-border lg:min-h-0 lg:border-e" aria-labelledby="pending-list-title">
            <div className="flex items-center justify-between px-4 pb-2 pt-5 sm:px-5">
              <h2 id="pending-list-title" className="text-sm font-semibold">Waiting for you</h2>
              <span className="text-xs text-muted-foreground">Oldest first</span>
            </div>
            <div className="space-y-0.5 p-2 sm:p-2.5 lg:h-[534px] lg:overflow-y-auto">
              {data.conversations.map((conversation) => (
                <ConversationRow
                  key={conversation.id}
                  conversation={conversation}
                  now={now}
                  active={conversation.id === effectiveSelectedId}
                  onClick={() => {
                    setSelectedId(conversation.id);
                    setMobileOpen(window.matchMedia("(max-width: 1023px)").matches);
                  }}
                />
              ))}
            </div>
          </section>

          <aside className="hidden min-h-0 lg:block" aria-label="Conversation detail">
            {selected ? (
              <ConversationPanel
                key={selected.id}
                conversation={selected}
                now={now}
                onHandled={handled}
                realtimeRevision={detailRevision}
              />
            ) : (
              <div className="grid h-full place-items-center px-8 text-center text-sm text-muted-foreground">
                <div>
                  <UserRound className="mx-auto mb-3 size-5" />
                  Select a conversation to see the details.
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="h-[88dvh] max-h-[88dvh] gap-0 overflow-hidden rounded-t-3xl p-0 lg:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Conversation</SheetTitle>
            <SheetDescription>Customer messages and follow-up actions.</SheetDescription>
          </SheetHeader>
          {selected && (
            <ConversationPanel
              key={selected.id}
              conversation={selected}
              now={now}
              onHandled={handled}
              onBack={() => setMobileOpen(false)}
              compactActions
              realtimeRevision={detailRevision}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
