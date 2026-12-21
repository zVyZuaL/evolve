import Link from "next/link";
import { AlertTriangle, CalendarDays } from "lucide-react";
import type { ProjectWithProgress } from "@/server/services/projects";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PRIORITY, PROJECT_CATEGORY } from "@/config/labels";
import { relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function ProjectCard({ p, today, className }: { p: ProjectWithProgress; today: string; className?: string }) {
  const late = p.dueDate && p.dueDate < today && p.status !== "done";
  return (
    <Link
      href={`/projects/${p.id}`}
      className={cn("block rounded-xl border border-border bg-bg-subtle p-3.5 transition-colors hover:border-border-strong hover:bg-surface-hover", className)}
    >
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
            <span className="size-2 shrink-0 rounded-full" style={{ background: p.color ?? "var(--fg-subtle)" }} />
            <span className="truncate">{p.name}</span>
          </p>
          <p className="mt-0.5 pl-4 text-[11px] text-fg-subtle">{PROJECT_CATEGORY[p.category]}</p>
        </div>
        {(p.priority === "urgent" || p.priority === "high") && <Badge tone={PRIORITY[p.priority].tone}>{PRIORITY[p.priority].label}</Badge>}
      </div>
      <Progress value={p.progress} tone={p.progress === 100 ? "success" : "accent"} />
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-fg-subtle">
        <span className={cn("flex items-center gap-1", late && "text-danger")}>
          {p.dueDate ? (
            <>
              {late ? <AlertTriangle className="size-3" /> : <CalendarDays className="size-3" />} {relativeDay(p.dueDate, today)}
            </>
          ) : (
            "Sans échéance"
          )}
        </span>
        <span className="tabular-nums">
          {p.overdueTasks > 0 && <span className="mr-2 text-danger">{p.overdueTasks} en retard</span>}
          {p.doneTasks}/{p.totalTasks} · {p.progress} %
        </span>
      </div>
    </Link>
  );
}
