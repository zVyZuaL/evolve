import { describe, expect, it } from "vitest";
import { computeStreaks, expectedBetween } from "./habits";
import { buildRule, excludedDates, occurrencesBetween, parseRRule } from "./recurrence";
import { minutesIn, zonedToUtc } from "./dates";

const T = "2026-12-23"; // mercredi
const daily = { frequency: "daily", target: 1 } as const;
const weekly = { frequency: "weekly", target: 3 } as const;

describe("séries d'habitudes", () => {
  it("compte les jours d'affilée, sans casser la série tant que la journée n'est pas finie", () => {
    const done = new Set(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-21", "2026-12-22"]);
    expect(computeStreaks(daily, done, T)).toEqual({ current: 2, best: 4 });
    expect(computeStreaks(daily, new Set([...done, T]), T).current).toBe(3);
    expect(computeStreaks(daily, done, "2026-12-24").current).toBe(0);
  });
  it("compte des semaines réussies pour une habitude hebdomadaire", () => {
    const done = new Set(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-21"]);
    expect(computeStreaks(weekly, done, T)).toEqual({ current: 2, best: 2 });
    expect(computeStreaks(weekly, new Set([...done, "2026-12-22", T]), T).current).toBe(3);
  });
  it("n'attend rien avant le début du suivi et plafonne à l'objectif", () => {
    const done = new Set(["2026-12-21", "2026-12-22"]);
    expect(expectedBetween(daily, done, "2026-12-20", "2026-11-24", T)).toEqual({ done: 2, expected: 4 });
    expect(expectedBetween(daily, done, "2026-12-20", "2026-12-01", "2026-12-07")).toEqual({ done: 0, expected: 0 });
    expect(expectedBetween({ frequency: "weekly", target: 1 }, done, "2026-12-21", "2026-12-21", "2026-12-27")).toEqual({ done: 1, expected: 1 });
  });
});

describe("séries d'événements", () => {
  it("déplie, limite et retire des dates", () => {
    const rule = buildRule("FREQ=WEEKLY", { until: "2027-01-20", excluded: ["2027-01-05"] });
    expect(parseRRule(rule)?.until).toBe("2027-01-20");
    expect(excludedDates(rule)).toEqual(["2027-01-05"]);
    expect(occurrencesBetween(rule, "2026-12-22", "2026-12-25", "2027-02-28")).toEqual(["2026-12-29", "2027-01-12", "2027-01-19"]);
  });
  it("garde le 31 après un mois court", () => {
    expect(occurrencesBetween("FREQ=MONTHLY", "2027-01-31", "2027-01-01", "2027-03-31")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
  it("convertit l'heure locale en été comme en hiver", () => {
    expect(zonedToUtc("2027-01-10", 540, "Europe/Paris").toISOString()).toBe("2027-01-10T08:00:00.000Z");
    expect(zonedToUtc("2027-07-10", 540, "Europe/Paris").toISOString()).toBe("2027-07-10T07:00:00.000Z");
    expect(minutesIn("Europe/Paris", new Date("2027-07-10T07:30:00Z"))).toBe(570);
  });
});
