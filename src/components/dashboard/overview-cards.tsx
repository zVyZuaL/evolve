import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarDays, FolderKanban, Gauge, MapPin, Target, ArrowUpRight } from "lucide-react";
import type { DashboardData } from "@/server/services/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { PRIORITY, PROJECT_CATEGORY, GOAL_HORIZON, PROJECT_STATUS } from "@/config/labels";
import { formatMinutes, formatTime, formatWeekdayShort, relativeDay, dayIn } from "@/lib/dates";
import { cn } from "@/lib/utils";

function CardLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-0.5 text-[11px] text-fg-subtle transition-colors hover:text-fg">
      {label} <ArrowUpRight className="size-3" />
    </Link>
  );
}

/* ---------------- Rendez-vous ---------------- */

export function EventsCard({ today, todayEvents, upcoming, tz }: { today: string; todayEvents: DashboardData["todayEvents"]; upcoming: DashboardData["upcomingEvents"]; tz: string }) {
  const later = upcoming.filter((e) => !todayEvents.some((t) => t.key === e.key));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="size-3.5" /> Rendez-vous
        </CardTitle>
        <CardLink href="/calendar" label="Calendrier" />
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {todayEvents.length === 0 && later.length === 0 && (
          <p className="py-4 text-center text-[13px] text-fg-subtle">
            Aucun rendez-vous à venir.
            <Link href="/calendar?new=1" className="mt-1 block text-[11px] text-accent hover:underline">Ajouter un rendez-vous</Link>
          </p>
        )}
        {[...todayEvents, ...later].map((e) => {
          const d = dayIn(tz, e.startAt);
          return (
            <div key={e.key} className="flex gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-hover">
              <div className="w-12 shrink-0 pt-px text-right">
                <p className="font-mono text-xs text-fg">{e.allDay ? "Jour" : formatTime(e.startAt, tz)}</p>
                {d !== today && <p className="text-[10px] text-fg-subtle">{relativeDay(d, today)}</p>}
              </div>
              <div className={cn("w-0.5 shrink-0 rounded-full", e.kind === "time_block" ? "bg-info" : e.kind === "deadline" ? "bg-danger" : "bg-accent")} />
              <div className="min-w-0">
                <p className="truncate text-[13px] text-fg">{e.title}</p>
                <p className="flex items-center gap-2 text-[11px] text-fg-subtle">
                  {!e.allDay && `${formatTime(e.startAt, tz)} – ${formatTime(e.endAt, tz)}`}
                  {e.location && (
                    <span className="flex items-center gap-0.5">
                      <MapPin className="size-3" /> {e.location}
                    </span>
                  )}
                  {e.projectName && <span>· {e.projectName}</span>}
                </p>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

/* ---------------- Productivité ---------------- */

export function ProductivityCard({ p, today }: { p: DashboardData["productivity"]; today: string }) {
  const max = Math.max(1, ...p.perDay.map((d) => d.count));
  const tone = p.score === null ? "text-fg-subtle" : p.score >= 70 ? "text-success" : p.score >= 40 ? "text-warning" : "text-danger";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gauge className="size-3.5" /> Productivité de la semaine
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className={cn("text-3xl font-semibold tracking-tight tabular-nums", tone)}>
              {p.score === null ? "—" : p.score}
              {p.score !== null && <span className="ml-0.5 text-base text-fg-subtle">/100</span>}
            </p>
            <p className="mt-1 text-[11px] text-fg-subtle">Moyenne des tâches et des habitudes réalisées</p>
          </div>
          <div className="flex h-16 items-end gap-1.5" role="img" aria-label="Tâches terminées par jour">
            {p.perDay.map((d) => (
              <div key={d.day} className="flex flex-col items-center gap-1">
                <div className="flex h-12 w-4 items-end overflow-hidden rounded-[3px] bg-surface-active">
                  <div
                    className={cn("w-full rounded-[3px] transition-[height] duration-500", d.day === today ? "bg-accent" : "bg-accent/50")}
                    style={{ height: `${(d.count / max) * 100}%` }}
                    title={`${d.count} tâche(s)`}
                  />
                </div>
                <span className={cn("text-[9px] capitalize", d.day === today ? "text-fg" : "text-fg-subtle")}>{formatWeekdayShort(d.day).slice(0, 2)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center">
          <Stat value={`${p.tasksDone}`} label={`terminée${p.tasksDone > 1 ? "s" : ""}`} />
          <Stat value={`${p.tasksPlannedOpen}`} label="restantes" />
          <Stat value={p.habitRate === null ? "—" : `${Math.round(p.habitRate * 100)} %`} label="habitudes" />
        </div>
        {p.minutes > 0 && <p className="mt-2 text-center text-[11px] text-fg-subtle">{formatMinutes(p.minutes)} de travail estimé accompli</p>}
      </CardContent>
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-sm font-medium tabular-nums text-fg">{value}</p>
      <p className="text-[10px] text-fg-subtle">{label}</p>
    </div>
  );
}

/* ---------------- Projets ---------------- */

export function ProjectsCard({ projects }: { projects: DashboardData["projects"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FolderKanban className="size-3.5" /> Avancement des projets
        </CardTitle>
        <CardLink href="/projects" label="Tous" />
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        {projects.length === 0 && <p className="py-4 text-center text-[13px] text-fg-subtle">Aucun projet actif.</p>}
        {projects.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className="-mx-2 rounded-lg px-2 py-1 transition-colors hover:bg-surface-hover">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="size-2 shrink-0 rounded-full" style={{ background: p.color ?? "var(--fg-subtle)" }} />
                <span className="truncate text-[13px] text-fg">{p.name}</span>
                <span className="hidden text-[11px] text-fg-subtle sm:inline">{PROJECT_CATEGORY[p.category]}</span>
              </div>
              <span className="shrink-0 text-[11px] tabular-nums text-fg-subtle">
                {p.totalTasks ? `${p.doneTasks}/${p.totalTasks} · ${p.progress} %` : PROJECT_STATUS[p.status]}
              </span>
            </div>
            <Progress value={p.progress} tone={p.progress === 100 ? "success" : "accent"} />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

/* ---------------- Objectifs ---------------- */

export function GoalsCard({ goals, today }: { goals: DashboardData["goals"]; today: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="size-3.5" /> Objectifs en cours
        </CardTitle>
        <CardLink href="/goals" label="Goals" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {goals.length === 0 && (
          <p className="py-4 text-center text-[13px] text-fg-subtle">
            Aucun objectif défini.
            <Link href="/goals?new=1" className="mt-1 block text-[11px] text-accent hover:underline">Définir un objectif</Link>
          </p>
        )}
        {goals.map((g) => (
          <div key={g.id}>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="truncate text-[13px] text-fg">{g.title}</span>
              <span className="shrink-0 text-[11px] text-fg-subtle">
                {GOAL_HORIZON[g.horizon]}
                {g.dueDate && ` · ${relativeDay(g.dueDate, today)}`}
              </span>
            </div>
            <Progress value={g.progress} tone="success" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/* ---------------- Échéances ---------------- */

const TYPE_LABEL = { task: "Tâche", project: "Projet", goal: "Objectif", milestone: "Jalon" } as const;

export function DeadlinesCard({ deadlines, today }: { deadlines: DashboardData["deadlines"]; today: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="size-3.5" /> Échéances importantes
        </CardTitle>
        <span className="text-[11px] text-fg-subtle">14 prochains jours</span>
      </CardHeader>
      <CardContent className="flex flex-col gap-0.5">
        {deadlines.length === 0 && <p className="py-4 text-center text-[13px] text-fg-subtle">Aucune échéance proche. Profites-en pour avancer sur le fond.</p>}
        {deadlines.slice(0, 8).map((d) => (
          <div key={`${d.type}-${d.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-hover">
            <span className={cn("w-20 shrink-0 text-[11px] font-medium", d.overdue ? "text-danger" : d.date === today ? "text-warning" : "text-fg-muted")}>
              {d.overdue && <AlertTriangle className="mr-1 inline size-3 -translate-y-px" />}
              {relativeDay(d.date, today)}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{d.title}</span>
            <span className="hidden text-[11px] text-fg-subtle sm:inline">{d.type === "task" ? d.projectName ?? TYPE_LABEL.task : d.type === "milestone" ? `Jalon · ${d.projectName}` : TYPE_LABEL[d.type]}</span>
            {d.priority && (d.priority === "urgent" || d.priority === "high") && (
              <Badge tone={PRIORITY[d.priority as keyof typeof PRIORITY].tone}>{PRIORITY[d.priority as keyof typeof PRIORITY].label}</Badge>
            )}
          </div>
        ))}
        {deadlines.length > 8 && <p className="px-2 pt-1 text-[11px] text-fg-subtle">+ {deadlines.length - 8} autres</p>}
      </CardContent>
    </Card>
  );
}
