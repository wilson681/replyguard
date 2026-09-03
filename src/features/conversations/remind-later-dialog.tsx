"use client";

import { ChevronLeft, ChevronRight, Clock3, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import {
  getZonedDateTimeParts,
  tomorrowMorning,
  zonedDateTimeToDate,
  type ZonedDateTimeParts,
} from "@/lib/time";
import { cn } from "@/lib/utils";

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

interface DraftTime {
  date: CalendarDate;
  hour: string;
  minute: string;
  period: "AM" | "PM";
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));

function toDraft(target: Date): DraftTime {
  const parts = getZonedDateTimeParts(target, DEFAULT_TIMEZONE);
  return {
    date: { year: parts.year, month: parts.month, day: parts.day },
    hour: String(parts.hour % 12 || 12).padStart(2, "0"),
    minute: String(parts.minute).padStart(2, "0"),
    period: parts.hour >= 12 ? "PM" : "AM",
  };
}

function initialTarget(now = new Date()) {
  return new Date(now.getTime() + 60 * 60 * 1000);
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function previousMonth(cursor: Pick<CalendarDate, "year" | "month">) {
  return cursor.month === 1
    ? { year: cursor.year - 1, month: 12 }
    : { year: cursor.year, month: cursor.month - 1 };
}

function nextMonth(cursor: Pick<CalendarDate, "year" | "month">) {
  return cursor.month === 12
    ? { year: cursor.year + 1, month: 1 }
    : { year: cursor.year, month: cursor.month + 1 };
}

function sameDate(left: CalendarDate, right: CalendarDate) {
  return left.year === right.year && left.month === right.month && left.day === right.day;
}

function dateKey(date: CalendarDate) {
  return Date.UTC(date.year, date.month - 1, date.day);
}

function targetFromDraft(draft: DraftTime) {
  const hour12 = Number(draft.hour);
  const hour = (hour12 % 12) + (draft.period === "PM" ? 12 : 0);
  const parts: ZonedDateTimeParts = {
    ...draft.date,
    hour,
    minute: Number(draft.minute),
  };
  return zonedDateTimeToDate(parts, DEFAULT_TIMEZONE);
}

export function RemindLaterDialog({
  open,
  onOpenChange,
  working,
  onSetReminder,
  triggerClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  working: boolean;
  onSetReminder: (until: Date) => Promise<void>;
  triggerClassName?: string;
}) {
  const [now, setNow] = useState(() => new Date());
  const [draft, setDraft] = useState<DraftTime>(() => toDraft(initialTarget()));
  const [monthCursor, setMonthCursor] = useState(() => {
    const initial = toDraft(initialTarget()).date;
    return { year: initial.year, month: initial.month };
  });
  const [selectedPreset, setSelectedPreset] = useState<string | null>("1-hour");
  const [presetTarget, setPresetTarget] = useState<Date | null>(() => initialTarget());

  useEffect(() => {
    if (!open) return;
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, [open]);

  function applyTarget(target: Date, preset: string | null) {
    const nextDraft = toDraft(target);
    setDraft(nextDraft);
    setMonthCursor({ year: nextDraft.date.year, month: nextDraft.date.month });
    setSelectedPreset(preset);
    setPresetTarget(preset ? target : null);
  }

  function clearPreset() {
    setSelectedPreset(null);
    setPresetTarget(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const openedAt = new Date();
      setNow(openedAt);
      applyTarget(initialTarget(openedAt), "1-hour");
    }
    onOpenChange(nextOpen);
  }

  const localToday = getZonedDateTimeParts(now, DEFAULT_TIMEZONE);
  const today: CalendarDate = {
    year: localToday.year,
    month: localToday.month,
    day: localToday.day,
  };
  const selectedAt = selectedPreset && presetTarget ? presetTarget : targetFromDraft(draft);
  const isFuture = selectedAt.getTime() > now.getTime();
  const firstWeekday =
    (new Date(Date.UTC(monthCursor.year, monthCursor.month - 1, 1)).getUTCDay() + 6) % 7;
  const calendarDays = Array.from(
    { length: firstWeekday + daysInMonth(monthCursor.year, monthCursor.month) },
    (_, index) => (index < firstWeekday ? null : index - firstWeekday + 1),
  );
  while (calendarDays.length % 7) calendarDays.push(null);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-MY", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(monthCursor.year, monthCursor.month - 1, 1))),
    [monthCursor],
  );
  const selectedLabel = new Intl.DateTimeFormat("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DEFAULT_TIMEZONE,
  }).format(selectedAt);
  const currentMonthKey = localToday.year * 12 + localToday.month;
  const previous = previousMonth(monthCursor);
  const previousDisabled = previous.year * 12 + previous.month < currentMonthKey;

  const quickOptions = [
    {
      id: "1-hour",
      label: "1 hour",
      target: () => new Date(Date.now() + 60 * 60 * 1000),
    },
    {
      id: "2-hours",
      label: "2 hours",
      target: () => new Date(Date.now() + 2 * 60 * 60 * 1000),
    },
    {
      id: "3-hours",
      label: "3 hours",
      target: () => new Date(Date.now() + 3 * 60 * 60 * 1000),
    },
    {
      id: "tomorrow",
      label: "Tomorrow morning",
      target: () => tomorrowMorning(new Date(), DEFAULT_TIMEZONE),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" className={cn("min-h-11 flex-1", triggerClassName)}>
          <Clock3 className="size-4" />
          Remind later
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[34rem] gap-5 bg-card">
        <DialogHeader className="pe-10">
          <DialogTitle>Remind me later</DialogTitle>
          <DialogDescription>Pause reminders for this conversation.</DialogDescription>
        </DialogHeader>

        <section aria-labelledby="quick-options-label">
          <p
            id="quick-options-label"
            className="mb-2.5 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground"
          >
            Remind me in
          </p>
          <div className="grid grid-cols-2 gap-2">
            {quickOptions.map((option) => (
              <Button
                key={option.id}
                type="button"
                variant="outline"
                className={cn(
                  "min-h-11 justify-start bg-background px-3",
                  selectedPreset === option.id &&
                    "border-brand/50 bg-accent text-accent-foreground ring-1 ring-brand/15",
                )}
                disabled={working}
                onClick={() => applyTarget(option.target(), option.id)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border bg-background p-3.5 sm:p-4" aria-labelledby="custom-label">
          <p
            id="custom-label"
            className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground"
          >
            Custom
          </p>
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="min-h-11 min-w-11"
              aria-label="Previous month"
              disabled={previousDisabled || working}
              onClick={() => {
                setMonthCursor(previous);
                clearPreset();
              }}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <p className="text-sm font-semibold" aria-live="polite">
              {monthLabel}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="min-h-11 min-w-11"
              aria-label="Next month"
              disabled={working}
              onClick={() => {
                setMonthCursor(nextMonth(monthCursor));
                clearPreset();
              }}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="mt-1 grid grid-cols-7 text-center" aria-hidden="true">
            {WEEKDAYS.map((weekday) => (
              <span key={weekday} className="py-1.5 text-[11px] font-medium text-muted-foreground">
                {weekday}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 place-items-center gap-0.5" role="grid" aria-label={monthLabel}>
            {calendarDays.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} className="h-10" aria-hidden="true" />;
              const date = { ...monthCursor, day };
              const disabled = dateKey(date) < dateKey(today);
              const selected = sameDate(date, draft.date);
              return (
                <Button
                  key={`${monthCursor.year}-${monthCursor.month}-${day}`}
                  type="button"
                  variant="ghost"
                  className={cn(
                    "size-10 rounded-lg p-0 font-normal tabular-nums",
                    selected && "bg-primary text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground",
                  )}
                  disabled={disabled || working}
                  aria-label={new Intl.DateTimeFormat("en-MY", {
                    dateStyle: "full",
                    timeZone: "UTC",
                  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)))}
                  aria-selected={selected}
                  role="gridcell"
                  onClick={() => {
                    setDraft((current) => ({ ...current, date }));
                    clearPreset();
                  }}
                >
                  {day}
                </Button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Selected</p>
              <p className="mt-1 text-sm font-medium">{selectedLabel}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Asia/Kuala Lumpur</p>
            </div>
            <div>
              <p className="mb-1.5 text-xs text-muted-foreground">Time</p>
              <div className="flex items-center gap-1.5">
                <Select
                  value={draft.hour}
                  disabled={working}
                  onValueChange={(hour) => {
                    setDraft((current) => ({ ...current, hour }));
                    clearPreset();
                  }}
                >
                  <SelectTrigger className="h-10 w-[4.4rem] bg-card font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HOURS.map((hour) => (
                      <SelectItem key={hour} value={hour}>{hour}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="font-semibold text-muted-foreground">:</span>
                <Select
                  value={draft.minute}
                  disabled={working}
                  onValueChange={(minute) => {
                    setDraft((current) => ({ ...current, minute }));
                    clearPreset();
                  }}
                >
                  <SelectTrigger className="h-10 w-[4.4rem] bg-card font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MINUTES.map((minute) => (
                      <SelectItem key={minute} value={minute}>{minute}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={draft.period}
                  disabled={working}
                  onValueChange={(period: "AM" | "PM") => {
                    setDraft((current) => ({ ...current, period }));
                    clearPreset();
                  }}
                >
                  <SelectTrigger className="h-10 w-[4.6rem] bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AM">AM</SelectItem>
                    <SelectItem value="PM">PM</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </section>

        <div className="min-h-5" aria-live="polite">
          {!isFuture && <p className="text-sm text-amber-700">Choose a future time.</p>}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="min-h-11" disabled={working}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            className="min-h-11"
            disabled={!isFuture || working}
            onClick={() => void onSetReminder(selectedAt)}
          >
            {working && <Loader2 className="size-4 animate-spin" />}
            Set reminder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
