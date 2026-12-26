import { describe, expect, it } from "vitest";
import { computeShifts, computeSlack, createsCycle, findConflicts, taskSpan, type PlannedTask } from "./planning";
import { budgetTotals, parseMoney, projectHealth, riskLevel, stakeholderStrategy } from "./pilotage";
import { parseDuration } from "./dates";

const t = (id: string, start: string, end: string, done = false): PlannedTask => ({ id, start, end, done });
const dep = (predecessorId: string, successorId: string) => ({ predecessorId, successorId });

describe("planning", () => {
  it("déduit la période d'une tâche", () => {
    expect(taskSpan({ startDate: null, dueDate: null, scheduledDate: null })).toBeNull();
    expect(taskSpan({ startDate: "2027-01-04", dueDate: "2027-01-08", scheduledDate: null })).toEqual({ start: "2027-01-04", end: "2027-01-08" });
    expect(taskSpan({ startDate: null, dueDate: "2027-01-08", scheduledDate: null })).toEqual({ start: "2027-01-08", end: "2027-01-08" });
    // Planifiée après son échéance : pas de barre à l'envers
    expect(taskSpan({ startDate: null, dueDate: "2027-01-08", scheduledDate: "2027-01-10" })).toEqual({ start: "2027-01-08", end: "2027-01-08" });
  });

  it("détecte les boucles, directes et indirectes", () => {
    const deps = [dep("a", "b"), dep("b", "c")];
    expect(createsCycle(deps, "a", ["c"])).toBe(true);
    expect(createsCycle(deps, "a", ["a"])).toBe(true);
    expect(createsCycle(deps, "c", ["a", "b"])).toBe(false);
  });

  it("calcule la marge et le chemin critique", () => {
    const tasks = [t("a", "2027-01-01", "2027-01-05"), t("b", "2027-01-06", "2027-01-10"), t("c", "2027-01-06", "2027-01-07"), t("seule", "2027-01-01", "2027-01-10")];
    const slack = computeSlack(tasks, [dep("a", "b"), dep("a", "c")]);
    expect(slack.get("a")).toBe(0);
    expect(slack.get("b")).toBe(0);
    expect(slack.get("c")).toBe(3);
    expect(slack.has("seule")).toBe(false);
    expect(computeSlack(tasks, []).size).toBe(0);
  });

  it("recale en cascade, sans toucher aux tâches terminées ni aux durées", () => {
    const tasks = [t("c", "2027-01-05", "2027-01-05"), t("a", "2027-01-01", "2027-01-05"), t("b", "2027-01-03", "2027-01-04"), t("d", "2027-01-01", "2027-01-01", true)];
    const deps = [dep("a", "b"), dep("b", "c"), dep("a", "d")];
    expect(findConflicts(tasks, deps)).toEqual([dep("a", "b")]);
    expect(computeShifts(tasks, deps).map((s) => [s.id, s.to])).toEqual([
      ["b", { start: "2027-01-06", end: "2027-01-07" }],
      ["c", { start: "2027-01-08", end: "2027-01-08" }],
    ]);
  });
});

describe("pilotage", () => {
  it("lit montants et durées", () => {
    expect(parseMoney("1 250,50 €")).toBe(125050);
    expect(parseMoney("19.99")).toBe(1999);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("12abc")).toBeNaN();
    expect(parseMoney("-5")).toBeNaN();
    expect([parseDuration("1h30"), parseDuration("1,5 h"), parseDuration("2h"), parseDuration("45 min"), parseDuration("45"), parseDuration("1 h 05")]).toEqual([90, 90, 120, 45, 45, 65]);
    expect(parseDuration("1h75")).toBeNaN();
    expect(parseDuration("demain")).toBeNaN();
  });

  it("estime le budget final : réel si soldé, sinon le plus élevé", () => {
    const line = (plannedCents: number, actualCents: number, settled: boolean, kind: "expense" | "income" = "expense") => ({ kind, plannedCents, actualCents, settled });
    const r = budgetTotals([line(100, 80, true), line(100, 40, false), line(100, 130, false), line(500, 0, false, "income")]);
    expect(r.expense).toEqual({ planned: 300, actual: 250, forecast: 310 });
    expect(r.income.forecast).toBe(500);
  });

  it("classe risques, parties prenantes et santé", () => {
    expect([4, 5, 10, 15].map(riskLevel)).toEqual(["low", "medium", "high", "critical"]);
    expect(stakeholderStrategy(5, 1)).toBe("Garder satisfait");
    const base = { done: false, projectOverdue: false, overdueTasks: 0, lateMilestones: 0, topRiskScore: 0, budgetCents: null, forecastCents: 0, openIssues: 0 };
    expect(projectHealth(base).level).toBe("good");
    expect(projectHealth({ ...base, overdueTasks: 2 })).toEqual({ level: "watch", reasons: ["2 tâches en retard"] });
    expect(projectHealth({ ...base, budgetCents: 100, forecastCents: 101 }).level).toBe("critical");
    expect(projectHealth({ ...base, budgetCents: 0, forecastCents: 0 }).level).toBe("good");
  });
});
