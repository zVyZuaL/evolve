import Link from "next/link";
import { ClipboardList, Compass, GanttChart, LayoutDashboard, ShieldAlert, Users, Wallet } from "lucide-react";
import { ScrollActiveNav } from "./scroll-active-nav";
import { cn } from "@/lib/utils";

export const PROJECT_TABS = [
  { value: "overview", label: "Vue d'ensemble", icon: LayoutDashboard },
  { value: "charter", label: "Cadrage (SWOT)", icon: Compass },
  { value: "planning", label: "Planning (Gantt)", icon: GanttChart },
  { value: "risks", label: "Risques", icon: ShieldAlert },
  { value: "budget", label: "Budget", icon: Wallet },
  { value: "team", label: "Équipe (RACI)", icon: Users },
  { value: "tracking", label: "Suivi", icon: ClipboardList },
] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number]["value"];

export const tabHref = (id: string, tab: ProjectTab) => `/projects/${id}${tab === "overview" ? "" : `?tab=${tab}`}`;

export function ProjectTabs({ id, active }: { id: string; active: ProjectTab }) {
  return (
    <ScrollActiveNav active={active} aria-label="Outils du projet" className="-mx-1 flex gap-0.5 overflow-x-auto border-b border-border px-1">
      {PROJECT_TABS.map(({ value, label, icon: Icon }) => (
        <Link
          key={value}
          href={tabHref(id, value)}
          scroll={false}
          aria-current={value === active ? "page" : undefined}
          className={cn(
            "-mb-px flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[13px] font-medium transition-colors",
            value === active ? "border-accent text-fg" : "border-transparent text-fg-subtle hover:text-fg-muted",
          )}
        >
          <Icon className="size-3.5" />
          {label}
        </Link>
      ))}
    </ScrollActiveNav>
  );
}
