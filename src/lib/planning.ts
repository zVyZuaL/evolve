/**
 * Calculs de planning (Gantt, dépendances, chemin critique). Fonctions pures, sans base de données.
 * Toutes les dépendances sont de type « fin à début » : le successeur commence le lendemain
 * de la fin du prédécesseur, au plus tôt.
 */
import { addDays, diffDays, type DateStr } from "./dates";

export type Dep = { predecessorId: string; successorId: string };
export type Dates = { startDate: DateStr | null; dueDate: DateStr | null; scheduledDate: DateStr | null };
export type PlannedTask = { id: string; start: DateStr; end: DateStr; done: boolean };

/** Période affichée d'une tâche, déduite des dates disponibles. null = tâche à dater. */
export function taskSpan(t: Dates): { start: DateStr; end: DateStr } | null {
  const end = t.dueDate ?? t.startDate ?? t.scheduledDate;
  if (!end) return null;
  const start = t.startDate ?? t.scheduledDate ?? end;
  return { start: start < end ? start : end, end };
}

/** Vrai si relier `predecessors` à `taskId` créerait une boucle. */
export function createsCycle(deps: Dep[], taskId: string, predecessors: string[]): boolean {
  const before = new Map<string, string[]>();
  for (const d of deps) {
    if (d.successorId === taskId) continue; // remplacées par les nouvelles
    before.set(d.successorId, [...(before.get(d.successorId) ?? []), d.predecessorId]);
  }
  const stack = [...predecessors];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(before.get(id) ?? []));
  }
  return false;
}

/** Ordre dans lequel chaque tâche vient après ses prédécesseurs. */
function topological(tasks: PlannedTask[], deps: Dep[]): PlannedTask[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const links = deps.filter((d) => byId.has(d.predecessorId) && byId.has(d.successorId));
  const waiting = new Map(tasks.map((t) => [t.id, 0]));
  for (const d of links) waiting.set(d.successorId, waiting.get(d.successorId)! + 1);
  const queue = tasks.filter((t) => waiting.get(t.id) === 0).sort((a, b) => a.start.localeCompare(b.start));
  const out: PlannedTask[] = [];
  while (queue.length) {
    const t = queue.shift()!;
    out.push(t);
    for (const d of links) {
      if (d.predecessorId !== t.id) continue;
      const n = waiting.get(d.successorId)! - 1;
      waiting.set(d.successorId, n);
      if (n === 0) queue.push(byId.get(d.successorId)!);
    }
  }
  return out;
}

/** Liens non respectés : le successeur commence avant la fin du prédécesseur. */
export function findConflicts(tasks: PlannedTask[], deps: Dep[]): Dep[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return deps.filter((d) => {
    const p = byId.get(d.predecessorId);
    const s = byId.get(d.successorId);
    return p && s && !s.done && s.start <= p.end;
  });
}

/**
 * Marge de chaque tâche liée, en jours : de combien elle peut glisser sans retarder la fin du
 * projet. Les tâches sans marge forment le chemin critique. Sans dépendance, il n'y a pas de chemin.
 */
export function computeSlack(tasks: PlannedTask[], deps: Dep[]): Map<string, number> {
  const slack = new Map<string, number>();
  const ids = new Set(tasks.map((t) => t.id));
  const links = deps.filter((d) => ids.has(d.predecessorId) && ids.has(d.successorId));
  if (!links.length) return slack;
  const linked = new Set(links.flatMap((d) => [d.predecessorId, d.successorId]));
  const projectEnd = tasks.reduce((m, t) => (t.end > m ? t.end : m), tasks[0].end);
  const latestStart = new Map<string, DateStr>();
  for (const t of topological(tasks, links).reverse()) {
    let latestEnd = projectEnd;
    for (const d of links) {
      if (d.predecessorId !== t.id) continue;
      const next = latestStart.get(d.successorId);
      if (!next) continue;
      const limit = addDays(next, -1);
      if (limit < latestEnd) latestEnd = limit;
    }
    latestStart.set(t.id, addDays(latestEnd, -diffDays(t.end, t.start)));
    if (linked.has(t.id)) slack.set(t.id, diffDays(latestEnd, t.end));
  }
  return slack;
}

export type Shift = { id: string; from: { start: DateStr; end: DateStr }; to: { start: DateStr; end: DateStr } };

/** Décalages nécessaires pour respecter toutes les dépendances, durées conservées. */
export function computeShifts(tasks: PlannedTask[], deps: Dep[]): Shift[] {
  const current = new Map(tasks.map((t) => [t.id, { start: t.start, end: t.end }]));
  const shifts: Shift[] = [];
  for (const t of topological(tasks, deps)) {
    if (t.done) continue;
    let earliest = t.start;
    for (const d of deps) {
      if (d.successorId !== t.id) continue;
      const p = current.get(d.predecessorId);
      if (p && p.end >= earliest) earliest = addDays(p.end, 1);
    }
    const delta = diffDays(earliest, t.start);
    if (delta <= 0) continue;
    const to = { start: earliest, end: addDays(t.end, delta) };
    current.set(t.id, to);
    shifts.push({ id: t.id, from: { start: t.start, end: t.end }, to });
  }
  return shifts;
}
