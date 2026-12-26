"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, Diamond, GanttChart, Loader2, Plus } from "lucide-react";
import type { PlanningTask, ProjectPlanning } from "@/server/services/project-planning";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useTaskEditor } from "@/components/tasks/task-editor";
import { addDays, addMonths, diffDays, formatDayShort, startOfWeek } from "@/lib/dates";
import type { Shift } from "@/lib/planning";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tool-title";
import { applyShiftsAction, previewShiftsAction, setTaskPlanningAction } from "@/app/actions/pilotage";
import { useItemEditor, type FieldDef } from "./item-editor";

const MILESTONE_FIELDS: FieldDef[] = [
  { name: "title", label: "Jalon", type: "text", required: true, full: true, placeholder: "ex. Ouverture des inscriptions" },
  { name: "dueDate", label: "Date", type: "date", required: true, full: true },
  { name: "description", label: "Description", type: "textarea" },
  { name: "done", label: "Jalon atteint", type: "checkbox" },
];

const ROW = 36;
const ZOOM = { day: 28, week: 12, month: 4 } as const;
type Zoom = keyof typeof ZOOM;
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });

export function PlanningPanel({ projectId, planning, today }: { projectId: string; planning: ProjectPlanning; today: string }) {
  const { tasks, deps, milestones, conflicts } = planning;
  const taskEditor = useTaskEditor();
  const milestone = useItemEditor({ kind: "milestone", projectId, fields: MILESTONE_FIELDS, noun: { create: "Nouveau jalon", edit: "Modifier le jalon" } });
  const [editing, setEditing] = useState<PlanningTask | null>(null);
  const [zoom, setZoom] = useState<Zoom>("week");

  const dated = tasks.filter((t) => t.span);
  const undated = tasks.filter((t) => !t.span && t.status !== "done");
  const hasChart = dated.length + milestones.length > 0;
  const critical = tasks.filter((t) => t.slack !== null && t.slack <= 0 && t.status !== "done").length;

  return (
    <div className="flex flex-col gap-4">
      {milestone.dialog}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title="Planifier la tâche" description={editing.title}>
            <PlanTaskForm task={editing} planning={planning} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>

      <ToolTitle icon={GanttChart} name="Diagramme de Gantt">Chaque barre est une tâche dans le temps, chaque flèche une dépendance, chaque losange un jalon.</ToolTitle>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<Zoom>
          label="Échelle du planning"
          value={zoom}
          onChange={setZoom}
          options={[{ value: "day", label: "Jours" }, { value: "week", label: "Semaines" }, { value: "month", label: "Mois" }]}
        />
        <div className="flex gap-2">
          <Button onClick={milestone.create}><Diamond /> Nouveau jalon</Button>
          <Button variant="primary" onClick={() => taskEditor.newTask({ projectId })}><Plus /> Nouvelle tâche</Button>
        </div>
      </div>

      {conflicts.length > 0 && <ConflictBanner projectId={projectId} count={conflicts.length} />}

      {hasChart ? (
        <>
          <Gantt planning={planning} dated={dated} today={today} zoom={zoom} onTask={setEditing} onMilestone={(m) => milestone.edit(m)} />
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fg-subtle">
            <Legend className="border-accent/60 bg-accent/30">À faire</Legend>
            <Legend className="border-success/50 bg-success/25">Terminée</Legend>
            {deps.length > 0 && <Legend className="border-warning bg-warning/25">Chemin critique (CPM){critical > 0 && ` : ${critical} tâche${critical > 1 ? "s" : ""} sans marge`}</Legend>}
            <span>Touche une barre pour changer ses dates ou ses dépendances.</span>
          </p>
        </>
      ) : (
        <EmptyState icon={GanttChart} title="Diagramme de Gantt vide" description={undated.length ? "Donne des dates aux tâches ci-dessous, ou ajoute un premier jalon." : "Ajoute des tâches avec des dates, ou un premier jalon."} />
      )}

      {undated.length > 0 && (
        <section aria-label="Tâches à dater" className="rounded-xl border border-dashed border-border p-3">
          <p className="mb-2 text-xs text-fg-subtle">Tâches à dater</p>
          <div className="flex flex-wrap gap-1.5">
            {undated.map((t) => (
              <Button key={t.id} size="sm" onClick={() => setEditing(t)} className="max-w-full"><span className="truncate">{t.title}</span></Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const Legend = ({ className, children }: { className: string; children: React.ReactNode }) => (
  <span className="flex items-center gap-1.5"><span aria-hidden className={cn("h-2.5 w-4 rounded-sm border", className)} />{children}</span>
);

function Gantt({ planning, dated, today, zoom, onTask, onMilestone }: { planning: ProjectPlanning; dated: PlanningTask[]; today: string; zoom: Zoom; onTask: (t: PlanningTask) => void; onMilestone: (m: ProjectPlanning["milestones"][number]) => void }) {
  const { deps, milestones, conflicts } = planning;
  const px = ZOOM[zoom];
  const scroller = useRef<HTMLDivElement>(null);
  const days = [today, ...dated.flatMap((t) => [t.span!.start, t.span!.end]), ...milestones.map((m) => m.dueDate)].sort();
  const from = startOfWeek(addDays(days[0], -7));
  // Au moins de quoi remplir l'écran, quelle que soit l'échelle
  const until = [addDays(days.at(-1)!, 14), addDays(from, Math.ceil(1100 / px))].sort()[1];
  const total = diffDays(until, from);
  const x = (d: string) => diffDays(d, from) * px;
  const width = total * px;
  const todayX = x(today);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = Math.max(0, todayX - 120);
  }, [todayX]);

  const months: string[] = [];
  for (let m = `${from.slice(0, 7)}-01`; m < until; m = addMonths(m, 1)) months.push(m);
  const ticks = zoom === "month" ? [] : Array.from({ length: Math.ceil(total / (zoom === "day" ? 1 : 7)) }, (_, i) => addDays(from, i * (zoom === "day" ? 1 : 7)));

  const rowOf = new Map(dated.map((t, i) => [t.id, milestones.length + i]));
  const spans = new Map(dated.map((t) => [t.id, t.span!]));
  const height = (milestones.length + dated.length) * ROW;
  const isConflict = (p: string, s: string) => conflicts.some((c) => c.predecessorId === p && c.successorId === s);
  const label = "sticky left-0 z-10 flex w-36 shrink-0 items-center gap-2 border-r border-border bg-bg px-3 text-left text-[13px] sm:w-56";

  return (
    <div ref={scroller} role="region" aria-label="Diagramme de Gantt" className="overflow-x-auto rounded-xl border border-border">
      <div className="relative w-max min-w-full">
        <div className="flex border-b border-border">
          <div className={cn(label, "text-[11px] text-fg-subtle")}>Tâche</div>
          <div className="relative h-11" style={{ width }}>
            {months.map((m) => {
              const left = Math.max(0, x(m));
              const right = Math.min(width, x(addMonths(m, 1)));
              return (
                <span key={m} className="absolute top-0 truncate border-l border-border py-1 pl-1.5 text-[10px] uppercase tracking-wide text-fg-subtle" style={{ left, width: right - left }}>
                  {right - left > 40 && monthName.format(new Date(`${m}T00:00:00Z`))}
                </span>
              );
            })}
            {ticks.map((d) => (
              <span key={d} className={cn("absolute bottom-1 text-[10px] tabular-nums", d === today ? "font-semibold text-accent" : "text-fg-subtle")} style={{ left: x(d) + 4 }}>{Number(d.slice(8))}</span>
            ))}
          </div>
        </div>

        <div className="relative">
          {milestones.map((m) => (
            <div key={m.id} className="flex border-b border-border/60" style={{ height: ROW }}>
              <button type="button" onClick={() => onMilestone(m)} className={cn(label, "text-fg hover:text-accent cursor-pointer")}>
                <Diamond className="size-3 shrink-0 text-fg-subtle" /> <span className="truncate">{m.title}</span>
              </button>
              <div className="relative" style={{ width }}>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onMilestone(m)}
                  title={`${m.title} · ${formatDayShort(m.dueDate)}`}
                  className="absolute top-1/2 flex -translate-y-1/2 items-center gap-2 cursor-pointer"
                  style={{ left: x(m.dueDate) + px / 2 - 7 }}
                >
                  <span className={cn("size-3.5 rotate-45 rounded-[3px]", m.done ? "bg-success" : m.dueDate < today ? "bg-danger" : "bg-fg")} />
                  <span className="whitespace-nowrap text-[11px] text-fg-subtle">{formatDayShort(m.dueDate)}</span>
                </button>
              </div>
            </div>
          ))}
          {dated.map((t) => {
            const { start, end } = t.span!;
            const done = t.status === "done";
            const critical = !done && t.slack !== null && t.slack <= 0;
            const late = !done && end < today;
            const w = (diffDays(end, start) + 1) * px;
            return (
              <div key={t.id} className="flex border-b border-border/60 last:border-0" style={{ height: ROW }}>
                <button type="button" onClick={() => onTask(t)} className={cn(label, "hover:text-accent cursor-pointer", done ? "text-fg-subtle line-through" : "text-fg")}>
                  <span className="truncate">{t.title}</span>
                </button>
                <div className="relative" style={{ width }}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => onTask(t)}
                    title={`${t.title} · ${formatDayShort(start)} → ${formatDayShort(end)}${t.slack !== null ? ` · marge ${Math.max(0, t.slack)} j` : ""}`}
                    data-critical={critical || undefined}
                    className={cn(
                      "absolute top-1/2 h-5 -translate-y-1/2 rounded-[5px] border transition hover:brightness-125 cursor-pointer",
                      done ? "border-success/50 bg-success/25" : critical ? "border-warning bg-warning/25" : "border-accent/60 bg-accent/30",
                    )}
                    style={{ left: x(start), width: Math.max(6, w) }}
                  />
                  {late && <span className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] text-danger" style={{ left: x(start) + Math.max(6, w) + 8 }}>En retard</span>}
                </div>
              </div>
            );
          })}

          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-36 sm:left-56" style={{ width }}>
            <div className="absolute inset-y-0 w-px bg-accent/70" style={{ left: todayX + px / 2 }} />
            <svg width={width} height={height} className="absolute left-0 top-0 overflow-visible">
              {deps.map((d) => {
                const p = spans.get(d.predecessorId);
                const s = spans.get(d.successorId);
                if (!p || !s) return null;
                const x1 = x(p.end) + px;
                const y1 = rowOf.get(d.predecessorId)! * ROW + ROW / 2;
                const x2 = x(s.start);
                const y2 = rowOf.get(d.successorId)! * ROW + ROW / 2;
                const mid = y1 + (y2 > y1 ? ROW / 2 : -ROW / 2);
                const path = x2 - x1 >= 12 ? `M${x1},${y1} H${x1 + 6} V${y2} H${x2 - 5}` : `M${x1},${y1} h6 V${mid} H${x2 - 11} V${y2} h6`;
                return (
                  <g key={`${d.predecessorId}-${d.successorId}`} className={isConflict(d.predecessorId, d.successorId) ? "text-danger" : "text-fg-muted"}>
                    <path d={path} fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" />
                    <path d={`M${x2 - 5},${y2 - 3.5} L${x2},${y2} L${x2 - 5},${y2 + 3.5} Z`} fill="currentColor" />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanTaskForm({ task, planning, onDone }: { task: PlanningTask; planning: ProjectPlanning; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const others = planning.tasks.filter((t) => t.id !== task.id);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "") || null;
    setError(null);
    start(async () => {
      const r = await setTaskPlanningAction(task.id, {
        startDate: str("startDate"),
        dueDate: str("dueDate"),
        milestoneId: str("milestoneId"),
        predecessorIds: f.getAll("predecessor").map(String),
      });
      if (!r.ok) return setError(r.error);
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Début">
          <Input type="date" name="startDate" defaultValue={task.startDate ?? task.scheduledDate ?? ""} />
        </Field>
        <Field label="Échéance">
          <Input type="date" name="dueDate" defaultValue={task.dueDate ?? ""} />
        </Field>
        <Field label="Jalon visé" className="col-span-2">
          <Select name="milestoneId" defaultValue={task.milestoneId ?? ""}>
            <option value="">Aucun</option>
            {planning.milestones.map((m) => <option key={m.id} value={m.id}>{m.title} ({formatDayShort(m.dueDate)})</option>)}
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-fg-muted">Commence après la fin de</legend>
        {others.length === 0 ? (
          <p className="text-xs text-fg-subtle">Ajoute d&apos;autres tâches au projet pour créer des dépendances.</p>
        ) : (
          <div className="flex max-h-48 flex-col overflow-y-auto rounded-lg border border-border bg-bg-subtle p-1">
            {others.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-fg-muted hover:bg-surface-hover">
                <input type="checkbox" name="predecessor" value={t.id} defaultChecked={task.predecessorIds.includes(t.id)} className="size-4 shrink-0 accent-[var(--accent)]" />
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                {t.span && <span className="shrink-0 text-[11px] text-fg-subtle">{formatDayShort(t.span.end)}</span>}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" onClick={onDone}>Annuler</Button>
        <Button type="submit" variant="primary" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
      </div>
    </form>
  );
}

/** Recalage : montre les nouvelles dates, puis attend la validation. */
function ConflictBanner({ projectId, count }: { projectId: string; count: number }) {
  const [shifts, setShifts] = useState<(Shift & { title: string })[] | null>(null);
  const [pending, start] = useTransition();
  const preview = () =>
    start(async () => {
      const r = await previewShiftsAction(projectId);
      if (!r.ok) return void toast.error(r.error);
      setShifts(r.data!);
    });
  const apply = () =>
    start(async () => {
      const r = await applyShiftsAction(projectId);
      if (!r.ok) return void toast.error(r.error);
      setShifts(null);
      toast.success("Planning recalé");
    });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5">
      <p className="flex items-center gap-2 text-[13px] text-danger">
        <AlertTriangle className="size-4 shrink-0" />
        {count > 1 ? `${count} dépendances ne sont pas respectées` : "1 dépendance n'est pas respectée"}
      </p>
      <Button size="sm" onClick={preview} disabled={pending}>Recaler le planning</Button>
      <Dialog open={shifts !== null} onOpenChange={(o) => !o && setShifts(null)}>
        {shifts && (
          <DialogContent title="Recaler le planning" description="Chaque tâche garde sa durée et commence après celles dont elle dépend. Rien n'est modifié avant ta validation.">
            <ul className="flex flex-col gap-1.5">
              {shifts.map((s) => (
                <li key={s.id} className="rounded-lg border border-border bg-bg-subtle/60 px-3 py-2">
                  <p className="truncate text-[13px] text-fg">{s.title}</p>
                  <p className="mt-0.5 text-xs text-fg-subtle">
                    Du {formatDayShort(s.from.start)} au {formatDayShort(s.from.end)}, déplacée du <span className="text-fg">{formatDayShort(s.to.start)} au {formatDayShort(s.to.end)}</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <Button onClick={() => setShifts(null)}>Annuler</Button>
              <Button variant="primary" onClick={apply} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Appliquer</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
