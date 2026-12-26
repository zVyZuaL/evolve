/** Calculs de suivi des habitudes : séries, taux de réussite. Fonctions pures. */
import { addDays, addMonths, diffDays, startOfWeek, type DateStr } from "./dates";

export type HabitRule = { frequency: "daily" | "weekly" | "monthly"; target: number };

type Period = { start: DateStr; end: DateStr };

/** Période (jour, semaine ou mois) contenant `day`. */
export function periodOf(h: HabitRule, day: DateStr, weekStartsOn = 1): Period {
  if (h.frequency === "daily") return { start: day, end: day };
  if (h.frequency === "weekly") {
    const start = startOfWeek(day, weekStartsOn);
    return { start, end: addDays(start, 6) };
  }
  const start = `${day.slice(0, 7)}-01`;
  return { start, end: addDays(addMonths(start, 1), -1) };
}

export function countBetween(done: Set<DateStr>, from: DateStr, to: DateStr): number {
  let n = 0;
  for (const d of done) if (d >= from && d <= to) n++;
  return n;
}

/**
 * Séries en cours et record, en périodes réussies d'affilée (jours, semaines ou mois).
 * La période en cours ne casse pas la série tant qu'elle n'est pas finie.
 */
export function computeStreaks(h: HabitRule, done: Set<DateStr>, today: DateStr, weekStartsOn = 1): { current: number; best: number } {
  if (!done.size) return { current: 0, best: 0 };
  const first = periodOf(h, [...done].sort()[0], weekStartsOn).start;
  let run = 0;
  let best = 0;
  for (let p = periodOf(h, first, weekStartsOn); p.start <= today; p = periodOf(h, addDays(p.end, 1), weekStartsOn)) {
    if (countBetween(done, p.start, p.end) >= h.target) run++;
    else if (p.end < today) run = 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

/** Réalisations comptées et attendues entre deux jours, depuis le début du suivi. */
export function expectedBetween(h: HabitRule, done: Set<DateStr>, since: DateStr, from: DateStr, to: DateStr): { done: number; expected: number } {
  const start = since > from ? since : from;
  if (start > to) return { done: 0, expected: 0 };
  const days = diffDays(to, start) + 1;
  const count = countBetween(done, start, to);
  const raw = h.frequency === "daily" ? days : (h.target * days) / (h.frequency === "weekly" ? 7 : 30);
  const expected = Math.max(1, Math.round(raw));
  // Dépasser l'objectif ne compense pas une autre habitude
  return { done: Math.min(count, expected), expected };
}
