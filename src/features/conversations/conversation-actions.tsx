"use client";

import { Check, Clock3, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { tomorrowMorning } from "@/lib/time";

async function runAction(id: string, body: object) {
  const response = await fetch(`/api/conversations/${id}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Action failed.");
  return payload;
}

export function ConversationActions({
  conversationId,
  phone,
  onHandled,
  compact = false,
}: {
  conversationId: string;
  phone: string;
  onHandled: () => void;
  compact?: boolean;
}) {
  const [working, setWorking] = useState(false);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [custom, setCustom] = useState("");

  async function markHandled() {
    setWorking(true);
    try {
      await runAction(conversationId, { action: "NO_REPLY_NEEDED" });
      toast.success("Marked as handled");
      onHandled();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update conversation.");
    } finally {
      setWorking(false);
    }
  }

  async function snooze(until: Date) {
    setWorking(true);
    try {
      await runAction(conversationId, { action: "SNOOZE", until: until.toISOString() });
      setSnoozeOpen(false);
      toast.success("Reminder snoozed");
      onHandled();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not snooze conversation.");
    } finally {
      setWorking(false);
    }
  }

  const options = [
    { label: "In 1 hour", date: () => new Date(Date.now() + 60 * 60 * 1000) },
    { label: "In 2 hours", date: () => new Date(Date.now() + 2 * 60 * 60 * 1000) },
    { label: "In 3 hours", date: () => new Date(Date.now() + 3 * 60 * 60 * 1000) },
    { label: "Tomorrow morning", date: () => tomorrowMorning(new Date(), DEFAULT_TIMEZONE) },
  ];

  return (
    <div className={compact ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2"}>
      <Button asChild className="min-h-11 flex-1">
        <a href={`https://wa.me/${phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
          Reply
          <ExternalLink className="size-3.5" />
        </a>
      </Button>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="min-h-11 flex-1">
            <Check className="size-4" />
            <span className={compact ? "sm:inline" : ""}>No reply needed</span>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>No reply needed?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              You won&apos;t receive reminders for this conversation unless the customer sends another message.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={working} onClick={markHandled}>
              {working && <Loader2 className="size-4 animate-spin" />}
              Mark as handled
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={snoozeOpen} onOpenChange={setSnoozeOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            className={compact ? "col-span-2 min-h-11" : "min-h-11 flex-1"}
          >
            <Clock3 className="size-4" />
            Remind later
          </Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="mx-auto max-h-[88dvh] max-w-xl rounded-t-3xl px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="text-left">
            <SheetTitle>Remind me later</SheetTitle>
            <SheetDescription>Pause reminders until a better time.</SheetDescription>
          </SheetHeader>
          <div className="grid gap-2 py-4">
            {options.map((option) => (
              <Button
                key={option.label}
                variant="outline"
                className="min-h-12 justify-start px-4"
                disabled={working}
                onClick={() => void snooze(option.date())}
              >
                {option.label}
              </Button>
            ))}
            <div className="mt-2 space-y-2 rounded-xl border bg-secondary/50 p-3">
              <Label htmlFor={`custom-snooze-${conversationId}`}>Custom time</Label>
              <div className="flex gap-2">
                <Input
                  id={`custom-snooze-${conversationId}`}
                  type="datetime-local"
                  className="min-h-11"
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                />
                <Button
                  className="min-h-11"
                  disabled={!custom || working}
                  onClick={() => void snooze(new Date(custom))}
                >
                  Set
                </Button>
              </div>
            </div>
          </div>
          <SheetFooter>
            <SheetClose asChild>
              <Button variant="ghost" className="min-h-11">Cancel</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
