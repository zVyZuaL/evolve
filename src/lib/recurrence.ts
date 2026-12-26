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
  /** Dernier jour possible, inclus */
  until?: DateStr;
};

export function parseRRule(rule: string): Recurrence | null {
  const parts = Object.fromEntries(
    rule
      .split("\n")[0]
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
  const u = /^(\d{4})(\d{2})(\d{2})/.exec(parts.UNTIL ?? "");
  return { freq, interval, byDay: byDay?.length ? byDay : undefined, until: u ? `${u[1]}-${u[2]}-${u[3]}` : undefined };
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

/*
 * Séries d'événements. La règle est stockée comme dans Google Calendar : une ligne RRULE,
 * suivie si besoin d'une ligne « EXDATE:20270104,20270111 » pour les dates retirées.
 */
const compact = (d: DateStr) => d.replaceAll("-", "");

export function excludedDates(rule: string): DateStr[] {
  const line = rule.split("\n").find((l) => l.startsWith("EXDATE:"));
  return line ? line.slice(7).split(",").map((d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`) : [];
}

export function buildRule(base: string, opts: { until?: DateStr | null; excluded?: DateStr[] } = {}): string {
  const main = base.split("\n")[0].split(";").filter((p) => !p.startsWith("UNTIL="));
  if (opts.until) main.push(`UNTIL=${compact(opts.until)}`);
  const ex = [...new Set(opts.excluded ?? [])].sort();
  return main.join(";") + (ex.length ? `\nEXDATE:${ex.map(compact).join(",")}` : "");
}

/** Jours d'une série commençant à `start`, compris entre `from` et `to` inclus. */
export function occurrencesBetween(rule: string, start: DateStr, from: DateStr, to: DateStr): DateStr[] {
  const r = parseRRule(rule);
  if (!r) return start >= from && start <= to ? [start] : [];
  const last = r.until && r.until < to ? r.until : to;
  const excluded = new Set(excludedDates(rule));
  const out: DateStr[] = [];
  let day: DateStr | null = start;
  for (let i = 1; day && day <= last && i < 20_000; i++) {
    if (day >= from && !excluded.has(day)) out.push(day);
    // Mois et années : toujours repartir du premier jour, pour que le 31 ne devienne pas le 28 après février
    day = r.freq === "MONTHLY" ? addMonths(start, i * r.interval) : r.freq === "YEARLY" ? addMonths(start, 12 * i * r.interval) : nextOccurrence(rule, day);
  }
  return out;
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
