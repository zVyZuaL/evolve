"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { BookOpen, Camera, Check, Circle, Dumbbell, Flame, GraduationCap, Languages, Laptop, Repeat, type LucideIcon } from "lucide-react";
import type { HabitToday } from "@/server/services/habits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STREAK_UNIT } from "@/config/labels";
import { cn } from "@/lib/utils";
import { setHabitDoneAction } from "@/app/actions/habits";

export const HABIT_ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  "book-open": BookOpen,
  languages: Languages,
  laptop: Laptop,
  camera: Camera,
  "graduation-cap": GraduationCap,
  circle: Circle,
};

function HabitButton({ habit }: { habit: HabitToday }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useOptimistic(habit.doneToday);
  const Icon = HABIT_ICONS[habit.icon] ?? Circle;
  const unit = STREAK_UNIT[habit.frequency];
  const streak = habit.frequency !== "daily" ? habit.streak : habit.streak + (done && !habit.doneToday ? 1 : 0) - (!done && habit.doneToday ? 1 : 0);

  return (
    <button
      onClick={() =>
        start(async () => {
          setDone(!done);
          const r = await setHabitDoneAction(habit.id, !done);
          if (!r.ok) toast.error(r.error);
        })
      }
      aria-pressed={done}
      aria-label={`${habit.name} : ${done ? "fait" : "à faire"}`}
      className={cn(
        "group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-150 cursor-pointer",
        done ? "border-success/30 bg-success/[0.07]" : "border-border bg-bg-subtle/50 hover:border-border-strong",
        pending && "opacity-70",
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
          done ? "bg-success text-white" : "bg-surface-active text-fg-muted group-hover:text-fg",
        )}
      >
        {done ? <Check className="size-4" strokeWidth={2.5} /> : <Icon className="size-3.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] text-fg">{habit.name}</span>
        <span className="mt-1 flex gap-[3px]" aria-hidden>
          {habit.last7.map((d, i) => {
            const isToday = i === 6;
            const filled = isToday ? done : d;
            return <span key={i} className={cn("h-1 w-2.5 rounded-full", filled ? "bg-success/80" : "bg-surface-active")} />;
          })}
        </span>
      </span>
      {streak > 0 && (
        <span className="flex items-center gap-0.5 text-[11px] font-medium text-warning" title={`Série : ${streak} ${unit}`}>
          <Flame className="size-3" /> {streak}
        </span>
      )}
    </button>
  );
}

export function HabitsCard({ habits }: { habits: HabitToday[] }) {
  const done = habits.filter((h) => h.doneToday).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Repeat className="size-3.5" /> Habitudes du jour
        </CardTitle>
        <span className="text-[11px] text-fg-subtle">
          {done}/{habits.length}
        </span>
      </CardHeader>
      <CardContent>
        {habits.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-fg-subtle">Aucune habitude suivie. Ajoute-les dans Goals.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {habits.map((h) => (
              <HabitButton key={h.id} habit={h} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
