import { Suspense } from "react";
import { Repeat, Target } from "lucide-react";
import { GoalCard } from "@/components/goals/goal-card";
import { NewGoalButton } from "@/components/goals/goal-dialog";
import { GoalsTabs } from "@/components/goals/goals-tabs";
import { NewHabitButton } from "@/components/goals/habit-dialog";
import { ArchivedHabits, HabitTracker } from "@/components/goals/habit-tracker";
import { RegularityChart } from "@/components/goals/regularity-chart";
import { Stat } from "@/components/projects/tools/stat";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { GOAL_HORIZON } from "@/config/labels";
import { addDays, addMonths, dayIn, diffDays, formatDayShort, formatMonth, startOfWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { listGoals, type GoalWithProgress } from "@/server/services/goals";
import { getHabitTracking, listArchivedHabits } from "@/server/services/habits";
import { getCtx } from "@/server/session";

export const metadata = { title: "Goals" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default function GoalsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        title="Goals"
        description="Tes objectifs, découpés en étapes, et les habitudes qui t'y mènent"
        actions={<Suspense><HeaderAction searchParams={searchParams} /></Suspense>}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <GoalsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderAction({ searchParams }: { searchParams: SP }) {
  return (await searchParams).tab === "habits" ? <NewHabitButton /> : <NewGoalButton />;
}

const validDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;

async function GoalsContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCtx();
  const today = dayIn(ctx.tz);
  const tab = sp.tab === "habits" ? "habits" : "goals";
  const period = sp.period === "month" ? "month" : "week";
  const date = validDay(sp.date) && sp.date <= today ? sp.date : today;
  const first = period === "week" ? startOfWeek(date, ctx.weekStartsOn) : `${date.slice(0, 7)}-01`;
  const last = period === "week" ? addDays(first, 6) : addDays(addMonths(first, 1), -1);
  const [goals, tracking, archived] = await Promise.all([listGoals(ctx), getHabitTracking(ctx, first, last, { today, weekStartsOn: ctx.weekStartsOn }), listArchivedHabits(ctx)]);
  const active = goals.filter((g) => g.status === "active");
  return (
    <div className="flex flex-col gap-4">
      <GoalsTabs tab={tab} goals={active.length} habits={tracking.rows.length} />
      {tab === "goals" ? (
        <Goals goals={goals} today={today} />
      ) : tracking.rows.length === 0 ? (
        <>
          <EmptyState icon={Repeat} title="Aucune habitude suivie" description="Sport, lecture, anglais… Ajoute ce que tu veux faire régulièrement." action={<NewHabitButton />} />
          <ArchivedHabits habits={archived} />
        </>
      ) : (
        <>
          <HabitStats tracking={tracking} />
          <HabitTracker
            rows={tracking.rows}
            days={Array.from({ length: diffDays(last, first) + 1 }, (_, i) => addDays(first, i))}
            period={period}
            date={date}
            today={today}
            title={period === "week" ? `${formatDayShort(first)} au ${formatDayShort(last)}` : formatMonth(first)}
          />
          <RegularityChart weeks={tracking.weeks} />
          <ArchivedHabits habits={archived} />
        </>
      )}
    </div>
  );
}

function HabitStats({ tracking }: { tracking: Awaited<ReturnType<typeof getHabitTracking>> }) {
  const [previous, current] = tracking.weeks.slice(-2);
  const best = [...tracking.rows].filter((r) => r.habit.frequency === "daily").sort((a, b) => b.current - a.current)[0];
  const rates = tracking.rows.filter((r) => r.rate30 !== null);
  const regular = [...rates].sort((a, b) => b.rate30! - a.rate30!)[0];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Cette semaine" value={current.rate === null ? "–" : `${current.rate} %`} hint={current.rate === null ? "Pas encore de suivi" : `${current.done} sur ${current.expected}`} />
      <Stat label="Semaine dernière" value={previous.rate === null ? "–" : `${previous.rate} %`} hint={previous.rate === null ? "Pas encore de suivi" : `${previous.done} sur ${previous.expected}`} />
      <Stat label="Plus longue série en cours" value={best?.current ? `${best.current} jour${best.current > 1 ? "s" : ""}` : "–"} hint={best?.current ? best.habit.name : "Coche une habitude chaque jour"} />
      <Stat label="La plus régulière" value={regular?.rate30 ? `${regular.rate30} %` : "–"} hint={regular?.rate30 ? `${regular.habit.name}, sur 30 jours` : "Pas encore de données"} />
    </div>
  );
}

function Goals({ goals, today }: { goals: GoalWithProgress[]; today: string }) {
  const active = goals.filter((g) => g.status === "active");
  const achieved = goals.filter((g) => g.status === "achieved");
  const abandoned = goals.filter((g) => g.status === "abandoned");
  if (!goals.length)
    return <EmptyState icon={Target} title="Aucun objectif défini" description="Choisis un résultat à atteindre, donne-lui une date et découpe-le en petites étapes." action={<NewGoalButton />} />;
  const steps = goals.flatMap((g) => g.stepList);
  const next = active.filter((g) => g.dueDate && g.dueDate >= today)[0];
  const late = active.filter((g) => g.dueDate && g.dueDate < today).length;
  const average = active.length ? Math.round(active.reduce((s, g) => s + g.progress, 0) / active.length) : 0;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="En cours" value={String(active.length)} hint={late ? `${late} en retard` : `${average} % en moyenne`} tone={late ? "warning" : undefined} />
        <Stat label="Étapes franchies" value={`${steps.filter((s) => s.done).length} sur ${steps.length}`} />
        <Stat label="Prochaine échéance" value={next ? formatDayShort(next.dueDate!) : "–"} hint={next?.title ?? "Aucune date fixée"} />
        <Stat label="Objectifs atteints" value={String(achieved.length)} tone={achieved.length ? "success" : undefined} />
      </div>
      {active.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
          {(Object.keys(GOAL_HORIZON) as (keyof typeof GOAL_HORIZON)[]).map((h) => (
            <Group key={h} title={GOAL_HORIZON[h]} goals={active.filter((g) => g.horizon === h)} today={today} column />
          ))}
        </div>
      )}
      <Group title="Résultats obtenus" goals={achieved} today={today} />
      {abandoned.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-fg-subtle hover:text-fg-muted">Objectifs abandonnés ({abandoned.length})</summary>
          <Group title="Abandonnés" goals={abandoned} today={today} />
        </details>
      )}
    </>
  );
}

/** Un groupe d'objectifs ; en colonne, il reste visible même vide sur grand écran. */
function Group({ title, goals, today, column }: { title: string; goals: GoalWithProgress[]; today: string; column?: boolean }) {
  if (!goals.length && !column) return null;
  return (
    <section aria-label={title} className={cn(!goals.length && "hidden lg:block")}>
      <h2 className="mb-2 mt-2 text-[13px] font-medium text-fg-muted">{title} <span className="text-fg-subtle">({goals.length})</span></h2>
      <div className={cn("grid grid-cols-1 gap-3", !column && "md:grid-cols-2 lg:grid-cols-3")}>
        {goals.map((g) => <GoalCard key={g.id} goal={g} today={today} />)}
        {!goals.length && <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-fg-subtle">Aucun objectif sur cet horizon</p>}
      </div>
    </section>
  );
}
