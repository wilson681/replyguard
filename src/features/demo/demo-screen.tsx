"use client";

import {
  ArrowLeft,
  BellRing,
  Clock3,
  Eraser,
  FlaskConical,
  MessageSquarePlus,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function DemoScreen() {
  const [name, setName] = useState("Jason Lim");
  const [phone, setPhone] = useState("60123456789");
  const [message, setMessage] = useState("Hi boss, this car still available?");
  const [digest, setDigest] = useState("");
  const [working, setWorking] = useState<string | null>(null);

  async function action(kind: string, includeMessage = true) {
    setWorking(kind);
    try {
      const response = await fetch(`/api/dev/demo/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(includeMessage ? { name, phone, message } : {}),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Demo action failed.");
      if (payload.digest) setDigest(payload.digest);
      toast.success(`${kind[0].toUpperCase()}${kind.slice(1)} complete`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Demo action failed.");
    } finally {
      setWorking(null);
    }
  }

  return (
    <main className="min-h-dvh bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3"><BrandMark /><div><p className="font-semibold">ReplyGuard Lab</p><p className="text-xs text-muted-foreground">Development tools</p></div></div>
          <Button asChild variant="ghost"><Link href="/pending"><ArrowLeft className="size-4" />Dashboard</Link></Button>
        </div>
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-6 text-amber-950">
          <div className="flex gap-3"><FlaskConical className="mt-1 size-4 shrink-0" /><p>This route is available only in local development. Every action calls the same services used by the Meta webhook and production scheduler.</p></div>
        </div>
        <div className="grid gap-5 md:grid-cols-[1.1fr_0.9fr]">
          <Card className="surface-shadow">
            <CardHeader><CardTitle className="text-base">Conversation simulator</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2"><Label htmlFor="demo-name">Customer name</Label><Input id="demo-name" value={name} onChange={(event) => setName(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="demo-phone">Phone</Label><Input id="demo-phone" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="demo-message">Message</Label><Textarea id="demo-message" rows={4} value={message} onChange={(event) => setMessage(event.target.value)} /></div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button disabled={!!working} onClick={() => void action("incoming")}><MessageSquarePlus className="size-4" />Simulate inbound</Button>
                <Button disabled={!!working} variant="outline" onClick={() => void action("outgoing")}><Send className="size-4" />Business reply</Button>
                <Button disabled={!!working} variant="outline" onClick={() => void action("overdue")}><Clock3 className="size-4" />Create overdue</Button>
                <Button disabled={!!working} variant="outline" onClick={() => void action("reset", false)}><Eraser className="size-4" />Reset data</Button>
              </div>
            </CardContent>
          </Card>
          <Card className="surface-shadow">
            <CardHeader><CardTitle className="text-base">Reminder engine</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Button disabled={!!working} className="w-full justify-start" onClick={() => void action("scan", false)}><BellRing className="size-4" />Trigger real scan</Button>
              <Button disabled={!!working} variant="outline" className="w-full justify-start" onClick={() => void action("digest", false)}><FlaskConical className="size-4" />Preview digest</Button>
              {digest && <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-secondary p-4 font-sans text-xs leading-5 text-foreground">{digest}</pre>}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
