"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { mainNav } from "@/config/navigation";
import { cn } from "@/lib/utils";

// Les 5 espaces les plus utilisés au quotidien, accessibles au pouce
const TABS = ["/dashboard", "/tasks", "/calendar", "/projects", "/assistant"];

export function MobileTabBar() {
  return (
    <Suspense fallback={<Tabs pathname="" />}>
      <ActiveTabs />
    </Suspense>
  );
}

function ActiveTabs() {
  return <Tabs pathname={usePathname()} />;
}

function Tabs({ pathname }: { pathname: string }) {
  const items = mainNav.filter((n) => TABS.includes(n.href)).sort((a, b) => TABS.indexOf(a.href) - TABS.indexOf(b.href));
  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-[10px] font-medium", active ? "text-fg" : "text-fg-subtle")}
          >
            <Icon className={cn("size-5", active && "text-accent")} strokeWidth={1.8} />
            {item.label === "AI Assistant" ? "IA" : item.label}
          </Link>
        );
      })}
    </nav>
  );
}
