"use client";

import { Repeat, Target } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { useUrlFilters } from "@/lib/use-url-filters";

export function GoalsTabs({ tab, goals, habits }: { tab: "goals" | "habits"; goals: number; habits: number }) {
  const { set } = useUrlFilters();
  return (
    <Segmented
      label="Objectifs ou habitudes"
      className="self-start"
      value={tab}
      onChange={(v) => set({ tab: v === "goals" ? null : v })}
      options={[
        { value: "goals", label: "Objectifs", icon: Target, count: goals },
        { value: "habits", label: "Habitudes", icon: Repeat, count: habits },
      ]}
    />
  );
}
