"use client";

import {
  BellRing,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Loader2,
  MessageCircle,
  Save,
  Smartphone,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

import { ErrorState, PageSkeleton } from "@/components/page-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useApiData } from "@/hooks/use-api-data";
import type { ReminderSettings, SettingsPayload } from "@/types/database";

function connectionCopy(status: SettingsPayload["business"]["webhook_status"]) {
  if (status === "HEALTHY") return { label: "Connected", detail: "Webhook healthy", color: "bg-emerald-600" };
  if (status === "ERROR") return { label: "Needs attention", detail: "Webhook error", color: "bg-red-600" };
  return { label: "Ready", detail: "Waiting for first webhook", color: "bg-amber-600" };
}

function lastWebhook(value: string | null) {
  if (!value) return "No webhook received yet";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

function TimingField({
  id,
  label,
  description,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  description: string;
  value: number;
  onChange: (value: number) => void;
  options: Array<{ value: number; label: string }>;
}) {
  const listed = options.some((option) => option.value === value);
  const [custom, setCustom] = useState(false);
  const customMode = custom || !listed;
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_210px] sm:items-center">
      <div>
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-2">
        <Select
          value={customMode ? "custom" : String(value)}
          onValueChange={(next) => {
            if (next === "custom") {
              setCustom(true);
              return;
            }
            setCustom(false);
            onChange(Number(next));
          }}
        >
          <SelectTrigger id={id} className="min-h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={String(option.value)}>{option.label}</SelectItem>
            ))}
            <SelectItem value="custom">Custom minutes</SelectItem>
          </SelectContent>
        </Select>
        {customMode && (
          <Input
            type="number"
            min={1}
            max={10_080}
            className="min-h-11"
            value={value}
            onChange={(event) => onChange(Number(event.target.value))}
            aria-label={`${label} custom minutes`}
          />
        )}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { data, setData, error, loading, refresh } = useApiData<SettingsPayload>("/api/settings");
  const [draft, setSettings] = useState<ReminderSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const settings = draft || data?.settings || null;

  const connection = useMemo(
    () => (data ? connectionCopy(data.business.webhook_status) : null),
    [data],
  );

  if (loading) return <PageSkeleton />;
  if (error || !data || !connection) return <ErrorState retry={refresh} />;
  if (!settings) return <PageSkeleton />;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!settings || !data) return;
    setSaving(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_reminder_minutes: settings.first_reminder_minutes,
          repeat_reminder_minutes: settings.repeat_reminder_minutes,
          work_start: settings.work_start.slice(0, 5),
          work_end: settings.work_end.slice(0, 5),
          timezone: settings.timezone,
          weekend_enabled: settings.weekend_enabled,
          reminder_recipient: settings.reminder_recipient?.replace(/\D/g, "") || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save settings.");
      setData({ ...data, settings: payload.settings });
      setSettings(null);
      toast.success("Settings saved");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  const demoTimingOptions = data.demoMode
    ? [
        { value: 1, label: "1 minute · Demo" },
        { value: 2, label: "2 minutes · Demo" },
        { value: 3, label: "3 minutes · Demo" },
      ]
    : [];
  const firstOptions = [
    ...demoTimingOptions,
    { value: 60, label: "1 hour" },
    { value: 120, label: "2 hours" },
    { value: 180, label: "3 hours" },
  ];
  const repeatOptions = [
    ...demoTimingOptions,
    { value: 60, label: "1 hour" },
    { value: 120, label: "2 hours" },
    { value: 180, label: "3 hours" },
    { value: 240, label: "4 hours" },
  ];

  return (
    <form onSubmit={save} className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">Preferences</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Settings</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Choose when and where ReplyGuard nudges you.</p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          {draft && <p className="text-xs font-medium text-amber-700" role="status">Unsaved changes</p>}
          <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save settings
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr] lg:items-start">
        <div className="space-y-5">
          <Card className="gap-0 border-border/90 py-0 surface-shadow">
            <CardHeader className="px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <BellRing className="size-4" />
                </span>
                <CardTitle className="text-base">Reminder timing</CardTitle>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
              <TimingField
                id="first-reminder"
                label="First reminder"
                description="How long a new message can wait before the first nudge."
                value={settings.first_reminder_minutes}
                onChange={(value) => setSettings({ ...settings, first_reminder_minutes: value })}
                options={firstOptions}
              />
              <Separator />
              <TimingField
                id="repeat-reminder"
                label="Repeat reminder"
                description="How long to wait before reminding you again."
                value={settings.repeat_reminder_minutes}
                onChange={(value) => setSettings({ ...settings, repeat_reminder_minutes: value })}
                options={repeatOptions}
              />
            </CardContent>
          </Card>

          <Card className="gap-0 border-border/90 py-0 surface-shadow">
            <CardHeader className="px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <Clock3 className="size-4" />
                </span>
                <CardTitle className="text-base">Working hours</CardTitle>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="work-start">Start</Label>
                  <Input id="work-start" type="time" className="min-h-11" value={settings.work_start.slice(0, 5)} onChange={(event) => setSettings({ ...settings, work_start: event.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="work-end">End</Label>
                  <Input id="work-end" type="time" className="min-h-11" value={settings.work_end.slice(0, 5)} onChange={(event) => setSettings({ ...settings, work_end: event.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="timezone">Timezone</Label>
                <Select value={settings.timezone} onValueChange={(timezone) => setSettings({ ...settings, timezone })}>
                  <SelectTrigger id="timezone" className="min-h-11 w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Asia/Kuala_Lumpur">Kuala Lumpur (GMT+8)</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary/60 px-4 py-3">
                <div>
                  <Label htmlFor="weekend-enabled">Weekend reminders</Label>
                  <p className="mt-1 text-xs text-muted-foreground">Off by default for quieter weekends.</p>
                </div>
                <Switch id="weekend-enabled" checked={settings.weekend_enabled} onCheckedChange={(weekend_enabled) => setSettings({ ...settings, weekend_enabled })} />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="gap-0 border-border/90 py-0 surface-shadow">
            <CardHeader className="px-5 py-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><MessageCircle className="size-4" /></span>
                  <CardTitle className="text-base">WhatsApp connection</CardTitle>
                </div>
                <Badge variant="outline" className="gap-1.5 rounded-full"><span className={`size-1.5 rounded-full ${connection.color}`} />{connection.label}</Badge>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="space-y-4 px-5 py-5">
              <div>
                <p className="text-sm font-medium">Meta Test Business Number</p>
                <p className="mt-1 text-xs text-muted-foreground">Official WhatsApp Cloud API</p>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-secondary/60 p-3">
                <div><p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Last webhook</p><p className="mt-1 text-xs font-medium">{lastWebhook(data.business.last_webhook_at)}</p></div>
                <div><p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Webhook</p><p className="mt-1 flex items-center gap-1.5 text-xs font-medium"><CheckCircle2 className="size-3.5 text-emerald-700" />{connection.detail}</p></div>
              </div>
            </CardContent>
          </Card>

          <Card className="gap-0 border-border/90 py-0 surface-shadow">
            <CardHeader className="px-5 py-5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground"><Smartphone className="size-4" /></span><CardTitle className="text-base">Reminder recipient</CardTitle></div></CardHeader>
            <Separator />
            <CardContent className="px-5 py-5">
              <Label htmlFor="recipient">WhatsApp number</Label>
              <Input
                id="recipient"
                inputMode="tel"
                className="mt-2 min-h-11"
                placeholder="60123456789"
                value={settings.reminder_recipient || ""}
                disabled={data.recipientFromEnvironment}
                onChange={(event) => setSettings({ ...settings, reminder_recipient: event.target.value })}
              />
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {data.recipientFromEnvironment ? "Managed securely through the deployment environment." : "Use the verified recipient number, including country code."}
              </p>
            </CardContent>
          </Card>

          {data.demoMode && (
            <Card className="border-amber-200/80 bg-amber-50/55 py-5 shadow-none">
              <CardContent className="flex gap-3 px-5">
                <FlaskConical className="mt-0.5 size-4 shrink-0 text-amber-800" />
                <div><p className="text-sm font-semibold text-amber-950">Demo mode enabled</p><p className="mt-1 text-xs leading-5 text-amber-900/75">The 1-minute first reminder is available for live testing. Production defaults remain unchanged.</p></div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </form>
  );
}
