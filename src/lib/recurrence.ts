import { addDays, addMonths, weekday, type DateStr } from "./dates";

/**
 * Sous-ensemble de RRULE (RFC 5545) suffisant pour les tâches répétitives :
 * FREQ=DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL=n, BYDAY=MO,TU,… (hebdomadaire).
 * Le format standard permettra la synchro avec Google Calendar.
 */
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

export type Recurrence = {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  byDay?: number[];
};

export function parseRRule(rule: string): Recurrence | null {
  const parts = Object.fromEntries(
    rule
      .replace(/^RRULE:/i, "")
      .split(";")
      .map((p) => p.split("=") as [string, string])
      .filter(([k, v]) => k && v)
      .map(([k, v]) => [k.toUpperCase(), v.toUpperCase()]),
  );
  const freq = parts.FREQ as Recurrence["freq"];
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  const interval = Math.max(1, Number(parts.INTERVAL ?? 1) || 1);
  const byDay = parts.BYDAY
    ? parts.BYDAY.split(",")
        .map((d: string) => DAYS.indexOf(d as (typeof DAYS)[number]))
        .filter((i: number) => i >= 0)
        .sort((a: number, b: number) => a - b)
    : undefined;
  return { freq, interval, byDay: byDay?.length ? byDay : undefined };
}

/** Prochaine occurrence strictement après `from`. */
export function nextOccurrence(rule: string, from: DateStr): DateStr | null {
  const r = parseRRule(rule);
  if (!r) return null;
  switch (r.freq) {
    case "DAILY":
      return addDays(from, r.interval);
    case "WEEKLY": {
      if (!r.byDay) return addDays(from, 7 * r.interval);
      const wd = weekday(from);
      const later = r.byDay.find((d) => d > wd);
      if (later !== undefined) return addDays(from, later - wd);
      // Premier jour listé de la semaine suivante (en respectant l'intervalle)
      return addDays(from, 7 * (r.interval - 1) + (7 - wd) + r.byDay[0]);
    }
    case "MONTHLY":
      return addMonths(from, r.interval);
    case "YEARLY":
      return addMonths(from, 12 * r.interval);
  }
}

export function describeRRule(rule: string): string {
  const r = parseRRule(rule);
  if (!r) return "Répétition personnalisée";
  const n = r.interval;
  const label = { DAILY: ["Chaque jour", `Tous les ${n} jours`], WEEKLY: ["Chaque semaine", `Toutes les ${n} semaines`], MONTHLY: ["Chaque mois", `Tous les ${n} mois`], YEARLY: ["Chaque année", `Tous les ${n} ans`] }[r.freq];
  const base = n === 1 ? label[0] : label[1];
  if (r.freq === "WEEKLY" && r.byDay) {
    const names = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
    return `${base} (${r.byDay.map((d) => names[d]).join(", ")})`;
  }
  return base;
}
