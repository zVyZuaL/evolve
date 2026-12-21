import { describe, expect, it } from "vitest";
import { nextOccurrence, describeRRule } from "./recurrence";
import { addDays, startOfWeek, startOfDayUtc, dayIn, relativeDay } from "./dates";

describe("dates", () => {
  it("additionne les jours en franchissant les mois", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
  it("trouve le lundi de la semaine", () => {
    expect(startOfWeek("2026-12-21")).toBe("2026-12-21"); // lundi
    expect(startOfWeek("2026-12-27")).toBe("2026-12-21"); // dimanche
  });
  it("convertit minuit local en UTC (heure d'hiver et d'été)", () => {
    expect(startOfDayUtc("2026-12-21", "Europe/Brussels").toISOString()).toBe("2026-12-20T23:00:00.000Z");
    expect(startOfDayUtc("2026-07-01", "Europe/Brussels").toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });
  it("calcule le jour local", () => {
    expect(dayIn("Europe/Brussels", new Date("2026-12-20T23:30:00Z"))).toBe("2026-12-21");
  });
  it("formate les jours relatifs", () => {
    expect(relativeDay("2026-12-22", "2026-12-21")).toBe("Demain");
    expect(relativeDay("2026-12-19", "2026-12-21")).toBe("Il y a 2 j");
  });
});

describe("récurrence", () => {
  it("quotidienne et intervalle", () => {
    expect(nextOccurrence("FREQ=DAILY", "2026-12-21")).toBe("2026-12-22");
    expect(nextOccurrence("FREQ=DAILY;INTERVAL=3", "2026-12-21")).toBe("2026-12-24");
  });
  it("hebdomadaire avec jours", () => {
    // lundi → mercredi → vendredi → lundi suivant
    expect(nextOccurrence("FREQ=WEEKLY;BYDAY=MO,WE,FR", "2026-12-21")).toBe("2026-12-23");
    expect(nextOccurrence("FREQ=WEEKLY;BYDAY=MO,WE,FR", "2026-12-25")).toBe("2026-12-28");
    expect(nextOccurrence("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO", "2026-12-21")).toBe("2027-01-04");
  });
  it("mensuelle en fin de mois", () => {
    expect(nextOccurrence("FREQ=MONTHLY", "2027-01-31")).toBe("2027-02-28");
  });
  it("règle invalide", () => {
    expect(nextOccurrence("FREQ=HOURLY", "2026-12-21")).toBeNull();
  });
  it("décrit en français", () => {
    expect(describeRRule("FREQ=WEEKLY;BYDAY=MO,TH")).toBe("Chaque semaine (lun, jeu)");
  });
});
