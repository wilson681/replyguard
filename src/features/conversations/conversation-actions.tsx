"use client";

import { Check, ExternalLink, Loader2 } from "lucide-react";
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
import { RemindLaterDialog } from "@/features/conversations/remind-later-dialog";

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

      <RemindLaterDialog
        open={snoozeOpen}
        onOpenChange={setSnoozeOpen}
        working={working}
        onSetReminder={snooze}
        triggerClassName={compact ? "col-span-2" : undefined}
      />
    </div>
  );
}
