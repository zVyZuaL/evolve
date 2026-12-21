import { Suspense } from "react";
import { CheckSquare } from "lucide-react";
import { getCtx } from "@/server/session";
import { listTasks, listTaskCategories, type TaskView } from "@/server/services/tasks";
import { listProjectsWithProgress } from "@/server/services/projects";
import { getPreferences } from "@/server/services/preferences";
import { dayIn, startOfWeek, formatDayShort, relativeDay } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TASK_VIEW_KEYS, type TaskViewKey } from "@/config/task-views";
import { TaskRow } from "@/components/tasks/task-row";
import { WeekBoard } from "@/components/tasks/week-board";
import { PlannerButton } from "@/components/tasks/planner-dialog";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { QuickAddTask } from "@/components/dashboard/quick-add-task";
import type { PriorityKey } from "@/config/labels";

export const metadata = { title: "Tasks" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function TasksPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        title="Tasks"
        description="Toutes tes tâches, filtrées et planifiées"
        actions={
          <>
            <PlannerButton />
            <NewTaskButton />
          </>
        }
      />
      <Suspense fallback={<TasksSkeleton />}>
        <TasksContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const PRIORITIES: PriorityKey[] = ["urgent", "high", "medium", "low"];

async function TasksContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCtx();
  const today = dayIn(ctx.tz);
  const viewParam = one(sp.view) as TaskViewKey | undefined;
  const view: TaskViewKey = (TASK_VIEW_KEYS as readonly string[]).includes(viewParam ?? "") ? viewParam! : "today";
  const priority = (one(sp.priority)?.split(",") ?? []).filter((p): p is PriorityKey => PRIORITIES.includes(p as PriorityKey));
  const filters = {
    today,
    weekStartsOn: ctx.weekStartsOn,
    priority: priority.length ? priority : undefined,
    project: one(sp.project) || undefined,
    category: one(sp.category) || undefined,
    q: one(sp.q) || undefined,
  };
  const countFor = (v: TaskView) => listTasks(ctx, { ...filters, view: v }).then((r) => r.length);

  const [tasks, projects, categories, prefs, cToday, cWeek, cOverdue, cUpcoming, cNodate] = await Promise.all([
    listTasks(ctx, { ...filters, view: view as TaskView, limit: view === "done" ? 200 : undefined }),
    listProjectsWithProgress(ctx, { today }),
    listTaskCategories(ctx),
    getPreferences(ctx.db, ctx.userId),
    countFor("today"),
    countFor("week"),
    countFor("overdue"),
    countFor("upcoming"),
    countFor("nodate"),
  ]);
  const projectOptions = projects.map((p) => ({ id: p.id, name: p.name, color: p.color }));
  const filtered = Boolean(filters.priority || filters.project || filters.category || filters.q);

  return (
    <div className="flex flex-col gap-4">
      <TaskFilters
        counts={{ today: cToday, week: cWeek, overdue: cOverdue, upcoming: cUpcoming, nodate: cNodate }}
        projects={projectOptions}
        categories={categories}
      />

      {view === "week" ? (
        <WeekBoard tasks={tasks} weekStart={startOfWeek(today, ctx.weekStartsOn)} today={today} capacity={prefs.dailyCapacityMinutes} />
      ) : (
        <Card className="p-2">
          {(view === "today" || view === "nodate") && !filtered && (
            <div className="p-1 pb-2">
              <QuickAddTask projects={projectOptions} today={today} defaultWhen={view === "nodate" ? "none" : "today"} />
            </div>
          )}
          {tasks.length === 0 ? (
            <EmptyState
              className="border-0"
              icon={CheckSquare}
              title={filtered ? "Aucune tâche ne correspond à ces filtres" : EMPTY[view]}
            />
          ) : view === "upcoming" || view === "all" || view === "done" ? (
            <Grouped tasks={tasks} today={today} view={view} />
          ) : (
            <div className="flex flex-col gap-0.5">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} today={today} focused={t.focusDate === today} />
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

const EMPTY: Record<TaskViewKey, string> = {
  today: "Rien de prévu aujourd'hui",
  week: "Semaine vide",
  overdue: "Aucune tâche en retard. Bravo.",
  upcoming: "Rien de planifié pour la suite",
  nodate: "Toutes tes tâches ont une date",
  all: "Aucune tâche pour l'instant",
  done: "Aucune tâche terminée pour l'instant",
};

function Grouped({ tasks, today, view }: { tasks: Awaited<ReturnType<typeof listTasks>>; today: string; view: TaskViewKey }) {
  const groups = new Map<string, typeof tasks>();
  for (const t of tasks) {
    let key: string;
    if (view === "done") key = t.completedAt ? dayIn("UTC", t.completedAt) : "—";
    else {
      const d = t.scheduledDate ?? t.dueDate;
      key = t.status === "done" || t.status === "cancelled" ? "zz-closed" : d ? (d < today ? "0-late" : d) : "zz-none";
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(t);
  }
  const label = (k: string) =>
    k === "0-late" ? "En retard" : k === "zz-none" ? "Sans date" : k === "zz-closed" ? "Terminées et annulées" : k === "—" ? "Date inconnue" : `${relativeDay(k, today)}${relativeDay(k, today) !== formatDayShort(k) ? ` · ${formatDayShort(k)}` : ""}`;
  return (
    <div className="flex flex-col gap-3">
      {[...groups.entries()].map(([k, list]) => (
        <section key={k} aria-label={label(k)}>
          <h3 className={`px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide ${k === "0-late" ? "text-danger" : "text-fg-subtle"}`}>
            {label(k)} <span className="ml-1 font-normal normal-case text-fg-subtle">{list.length}</span>
          </h3>
          <div className="flex flex-col gap-0.5">
            {list.map((t) => (
              <TaskRow key={t.id} task={t} today={today} focused={t.focusDate === today} canFocus={view !== "done"} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TasksSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-9 w-full max-w-xl" />
      <Skeleton className="h-8 w-full max-w-2xl" />
      <Skeleton className="h-96" />
    </div>
  );
}
