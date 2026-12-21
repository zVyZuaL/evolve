"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ProjectWithProgress } from "@/server/services/projects";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PRIORITY, PROJECT_CATEGORY, PROJECT_STATUS } from "@/config/labels";
import { relativeDay, formatDayShort } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Key = "name" | "category" | "status" | "priority" | "dueDate" | "progress";
const PRIO_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };
const STATUS_RANK = { in_progress: 0, todo: 1, paused: 2, done: 3 };

export function ProjectList({ projects, today }: { projects: ProjectWithProgress[]; today: string }) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "dueDate", dir: 1 });
  const sorted = [...projects].sort((a, b) => {
    const v = (p: ProjectWithProgress): string | number =>
      sort.key === "priority" ? PRIO_RANK[p.priority] : sort.key === "status" ? STATUS_RANK[p.status] : sort.key === "dueDate" ? p.dueDate ?? "9999" : sort.key === "progress" ? p.progress : sort.key === "category" ? PROJECT_CATEGORY[p.category] : p.name.toLowerCase();
    const x = v(a), y = v(b);
    return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
  });
  const onSort = (k: Key) => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : 1 }));
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[720px] text-[13px]">
        <thead className="border-b border-border bg-bg-subtle text-[11px] text-fg-subtle">
          <tr>
            <Th k="name" sort={sort} onSort={onSort}>Projet</Th>
            <Th k="category" sort={sort} onSort={onSort}>Catégorie</Th>
            <Th k="status" sort={sort} onSort={onSort}>Statut</Th>
            <Th k="priority" sort={sort} onSort={onSort}>Priorité</Th>
            <Th k="dueDate" sort={sort} onSort={onSort}>Échéance</Th>
            <Th k="progress" sort={sort} onSort={onSort} className="w-48">Progression</Th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
              <td className="px-3 py-2.5">
                <Link href={`/projects/${p.id}`} className="flex items-center gap-2 font-medium text-fg hover:text-accent">
                  <span className="size-2 rounded-full" style={{ background: p.color ?? "var(--fg-subtle)" }} />
                  {p.name}
                </Link>
              </td>
              <td className="px-3 py-2.5 text-fg-muted">{PROJECT_CATEGORY[p.category]}</td>
              <td className="px-3 py-2.5 text-fg-muted">{PROJECT_STATUS[p.status]}</td>
              <td className="px-3 py-2.5"><Badge tone={PRIORITY[p.priority].tone}>{PRIORITY[p.priority].label}</Badge></td>
              <td className={cn("px-3 py-2.5 text-fg-muted", p.dueDate && p.dueDate < today && p.status !== "done" && "text-danger")}>
                {p.dueDate ? <span title={formatDayShort(p.dueDate)}>{relativeDay(p.dueDate, today)}</span> : "—"}
              </td>
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Progress value={p.progress} className="flex-1" tone={p.progress === 100 ? "success" : "accent"} />
                  <span className="w-16 text-right text-[11px] tabular-nums text-fg-subtle">{p.doneTasks}/{p.totalTasks}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Th({ k, sort, onSort, children, className }: { k: Key; sort: { key: Key; dir: 1 | -1 }; onSort: (k: Key) => void; children: React.ReactNode; className?: string }) {
  return (
    <th className={cn("px-3 py-2 text-left font-medium", className)} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => onSort(k)} className="flex items-center gap-1 hover:text-fg cursor-pointer">
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  );
}
