import { Suspense } from "react";
import { getCtx, requireUser } from "@/server/session";
import { getDashboard } from "@/server/services/dashboard";
import { formatDayLong } from "@/lib/dates";
import { Skeleton } from "@/components/ui/skeleton";
import { FocusCard } from "@/components/dashboard/focus-card";
import { TodayTasksCard } from "@/components/dashboard/today-tasks-card";
import { HabitsCard } from "@/components/dashboard/habits-card";
import { QuickNotesCard } from "@/components/dashboard/quick-notes-card";
import { AttentionBar } from "@/components/dashboard/attention-bar";
import { DeadlinesCard, EventsCard, GoalsCard, ProductivityCard, ProjectsCard } from "@/components/dashboard/overview-cards";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function greeting(tz: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: tz }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  if (h < 5) return "Bonne nuit";
  if (h < 18) return "Bonjour";
  return "Bonsoir";
}

async function Dashboard() {
  const [user, ctx] = await Promise.all([requireUser(), getCtx()]);
  const d = await getDashboard(ctx, { weekStartsOn: ctx.weekStartsOn });
  const firstName = user.name.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-medium text-fg-subtle first-letter:uppercase">{formatDayLong(d.today)}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {greeting(ctx.tz)}, {firstName}
        </h1>
        <AttentionBar data={d} />
      </header>

      <section aria-labelledby="today-title" className="flex flex-col gap-3">
        <h2 id="today-title" className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Aujourd&apos;hui</h2>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <FocusCard focus={d.focus} suggestions={d.suggestions} today={d.today} />
            <TodayTasksCard
              tasks={d.todayTasks}
              doneToday={d.doneToday}
              today={d.today}
              focusFull={d.focus.length >= 3}
              projects={d.projects.map((p) => ({ id: p.id, name: p.name, color: p.color }))}
            />
          </div>
          <div className="flex flex-col gap-4">
            <EventsCard today={d.today} todayEvents={d.todayEvents} upcoming={d.upcomingEvents} tz={ctx.tz} />
            <QuickNotesCard notes={d.quickNotes} />
          </div>
        </div>
      </section>

      <section aria-labelledby="overview-title" className="flex flex-col gap-3">
        <h2 id="overview-title" className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Vue d&apos;ensemble</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <HabitsCard habits={d.habits} />
          <ProductivityCard p={d.productivity} today={d.today} />
          <ProjectsCard projects={d.projects} />
          <div className="flex flex-col gap-4">
            <DeadlinesCard deadlines={d.deadlines} today={d.today} />
            <GoalsCard goals={d.goals} today={d.today} />
          </div>
        </div>
      </section>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Chargement du tableau de bord">
      <div>
        <Skeleton className="h-3 w-32" />
        <Skeleton className="mt-2 h-7 w-56" />
        <Skeleton className="mt-3 h-4 w-80" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}
