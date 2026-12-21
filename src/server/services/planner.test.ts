import { describe, expect, it } from "vitest";
import { computePlan, type PlanTask } from "./planner";

const t = (id: string, priority: PlanTask["priority"], dueDate: string | null, estimateMinutes: number | null = 60): PlanTask => ({ id, title: id, priority, dueDate, estimateMinutes });
const TODAY = "2026-12-21";

describe("planification", () => {
  it("place les tâches urgentes et proches de l'échéance en premier", () => {
    const plan = computePlan({ today: TODAY, days: 3, capacity: 120, tasks: [t("bas", "low", null), t("urgent", "urgent", null), t("echeance", "medium", "2026-12-21")] });
    expect(plan.days[0].tasks.map((x) => x.id)).toEqual(["urgent", "echeance"]);
    expect(plan.days[1].tasks.map((x) => x.id)).toEqual(["bas"]);
  });

  it("respecte la capacité diminuée des rendez-vous et des tâches déjà planifiées", () => {
    const plan = computePlan({ today: TODAY, days: 2, capacity: 120, busy: { [TODAY]: 60 }, fixed: { [TODAY]: 30 }, tasks: [t("a", "high", null, 45)] });
    expect(plan.days[0].tasks).toHaveLength(0);
    expect(plan.days[1].tasks.map((x) => x.id)).toEqual(["a"]);
  });

  it("ne dépasse jamais l'échéance et signale les tâches à risque", () => {
    const plan = computePlan({ today: TODAY, days: 5, capacity: 60, tasks: [t("x", "urgent", TODAY, 60), t("y", "high", TODAY, 60)] });
    expect(plan.days[0].tasks.map((x) => x.id).sort()).toEqual(["x", "y"]);
    expect(plan.atRisk).toEqual(["y"]);
  });

  it("met de côté ce qui ne tient pas sans échéance proche", () => {
    const plan = computePlan({ today: TODAY, days: 1, capacity: 30, tasks: [t("long", "medium", null, 240)] });
    expect(plan.unplanned.map((x) => x.id)).toEqual(["long"]);
  });

  it("utilise 30 min par défaut sans estimation", () => {
    const plan = computePlan({ today: TODAY, days: 1, capacity: 60, tasks: [t("a", "medium", null, null), t("b", "medium", null, null)] });
    expect(plan.days[0].planned).toBe(60);
  });
});
