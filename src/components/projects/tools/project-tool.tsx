import type { Ctx } from "@/server/context";
import { listItems } from "@/server/services/project-items";
import { getProjectPlanning, listRaci } from "@/server/services/project-planning";
import { getCharter, getTimeSummary } from "@/server/services/pilotage";
import { listTasks } from "@/server/services/tasks";
import type { ProjectTab } from "./project-tabs";
import { CharterPanel } from "./charter-panel";
import { PlanningPanel } from "./planning-panel";
import { RisksPanel } from "./risks-panel";
import { BudgetPanel } from "./budget-panel";
import { TeamPanel } from "./team-panel";
import { TrackingPanel } from "./tracking-panel";

/** Charge et affiche l'outil choisi : seules les données de l'onglet ouvert sont lues. */
export async function ProjectTool({ ctx, projectId, tab, today }: { ctx: Ctx; projectId: string; tab: Exclude<ProjectTab, "overview">; today: string }) {
  switch (tab) {
    case "charter":
      return <CharterPanel key={projectId} projectId={projectId} charter={await getCharter(ctx, projectId)} />;
    case "planning":
      return <PlanningPanel projectId={projectId} planning={await getProjectPlanning(ctx, projectId)} today={today} />;
    case "risks":
      return <RisksPanel projectId={projectId} risks={await listItems(ctx, "risk", projectId)} today={today} />;
    case "budget": {
      const [items, charter] = await Promise.all([listItems(ctx, "budget", projectId), getCharter(ctx, projectId)]);
      return <BudgetPanel projectId={projectId} items={items} budgetCents={charter?.budgetCents ?? null} />;
    }
    case "team": {
      const [people, tasks, raci] = await Promise.all([
        listItems(ctx, "stakeholder", projectId),
        listTasks(ctx, { project: projectId, status: ["todo", "in_progress"], today }),
        listRaci(ctx, projectId),
      ]);
      return <TeamPanel projectId={projectId} people={people} tasks={tasks.map((t) => ({ id: t.id, title: t.title }))} raci={raci} />;
    }
    case "tracking": {
      const [time, tasks, logs] = await Promise.all([
        getTimeSummary(ctx, projectId, today),
        listTasks(ctx, { project: projectId, today }),
        listItems(ctx, "log", projectId),
      ]);
      return (
        <TrackingPanel
          projectId={projectId}
          today={today}
          entries={time.entries}
          total={time.total}
          lastWeek={time.lastWeek}
          tasks={tasks.map((t) => ({ id: t.id, title: t.title, estimate: t.status === "cancelled" ? null : t.estimateMinutes, logged: time.byTask.get(t.id) ?? 0 }))}
          logs={logs}
        />
      );
    }
  }
}
