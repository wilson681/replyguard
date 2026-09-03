"use client";

import { Clock3, History, Settings, Wifi } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";
import type { SettingsPayload } from "@/types/database";

const navigation = [
  { href: "/pending", label: "Pending", icon: Clock3 },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDev = pathname.startsWith("/dev/");
  const [health, setHealth] = useState<"HEALTHY" | "WAITING" | "ERROR">("WAITING");

  useEffect(() => {
    if (isDev) return;
    fetch("/api/settings", { cache: "no-store" })
      .then(async (response) => (response.ok ? ((await response.json()) as SettingsPayload) : null))
      .then((payload) => payload && setHealth(payload.business.webhook_status))
      .catch(() => setHealth("ERROR"));
  }, [isDev]);

  if (isDev) return <>{children}</>;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-4 sm:px-6 lg:h-[72px] lg:px-8">
          <Link
            href="/pending"
            className="flex min-h-11 items-center gap-2.5 rounded-lg pe-2 font-semibold tracking-[-0.02em] focus-visible:outline-2"
            aria-label="ReplyGuard pending conversations"
          >
            <BrandMark />
            <span className="text-[17px]">ReplyGuard</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {navigation.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                    active && "bg-secondary text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex min-h-11 items-center gap-2 rounded-full border bg-card px-3 text-xs font-medium text-muted-foreground surface-shadow">
            <span
              className={cn(
                "size-2 rounded-full",
                health === "HEALTHY" && "bg-emerald-600",
                health === "WAITING" && "bg-amber-600",
                health === "ERROR" && "bg-red-600",
              )}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {health === "HEALTHY" ? "WhatsApp Connected" : health === "ERROR" ? "Connection issue" : "Ready to connect"}
            </span>
            <Wifi className="size-4 sm:hidden" aria-label="WhatsApp connection" />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1180px] px-4 pb-28 pt-7 sm:px-6 lg:px-8 lg:pb-12 lg:pt-10">
        {children}
      </main>

      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-card/95 px-4 pt-2 backdrop-blur-xl md:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          {navigation.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-muted-foreground transition-colors active:bg-secondary",
                  active && "text-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "text-brand")} strokeWidth={active ? 2.2 : 1.8} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
