"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Clock, Copy, FileText, Loader2, NotebookPen, Plus, ScrollText } from "lucide-react";
import type { LogEntry, TimeEntry } from "@/server/services/project-items";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { PROJECT_LOG_KIND } from "@/config/labels";
import { formatDayShort, formatMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ToolTitle } from "./tool-title";
import { buildReportAction } from "@/app/actions/pilotage";
import { createProjectNoteAction } from "@/app/actions/projects";
import { optionsOf, useItemEditor, type FieldDef } from "./item-editor";
import { Stat } from "./stat";

type TaskTime = { id: string; title: string; estimate: number | null; logged: number };
type Props = {
  projectId: string;
  today: string;
  entries: (TimeEntry & { taskTitle: string | null })[];
  total: number;
  lastWeek: number;
  tasks: TaskTime[];
  logs: LogEntry[];
};

export function TrackingPanel({ projectId, today, entries, total, lastWeek, tasks, logs }: Props) {
  const timeFields: FieldDef[] = [
    { name: "minutes", label: "Durée", type: "duration", required: true, placeholder: "ex. 1h30" },
    { name: "date", label: "Date", type: "date", required: true, defaultValue: today },
    { name: "taskId", label: "Tâche", type: "select", full: true, options: [{ value: "", label: "Projet en général" }, ...tasks.map((t) => ({ value: t.id, label: t.title }))] },
    { name: "note", label: "Note", type: "textarea" },
  ];
  const logFields: FieldDef[] = [
    { name: "title", label: "Titre", type: "text", required: true, full: true, placeholder: "ex. Salle retenue : gymnase municipal" },
    { name: "kind", label: "Type", type: "select", options: optionsOf(PROJECT_LOG_KIND), defaultValue: "decision" },
    { name: "date", label: "Date", type: "date", required: true, defaultValue: today },
    { name: "detail", label: "Détail", type: "textarea", placeholder: "Contexte, raisons, conséquences" },
    { name: "closed", label: "Résolu ou traité", type: "checkbox" },
  ];
  const time = useItemEditor({ kind: "time", projectId, fields: timeFields, noun: { create: "Saisir du temps", edit: "Modifier la saisie" } });
  const log = useItemEditor({ kind: "log", projectId, fields: logFields, noun: { create: "Nouvelle entrée du journal", edit: "Modifier l'entrée" } });
  const estimated = tasks.reduce((s, t) => s + (t.estimate ?? 0), 0);
  const compared = tasks.filter((t) => t.logged > 0);
  const history = [...logs].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex flex-col gap-4">
      {time.dialog}
      {log.dialog}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Temps passé" value={total ? formatMinutes(total) : "0 h"} />
        <Stat label="7 derniers jours" value={lastWeek ? formatMinutes(lastWeek) : "0 h"} />
        <Stat label="Temps estimé des tâches" value={estimated ? formatMinutes(estimated) : "—"} />
        <Stat label="Problèmes ouverts" value={String(logs.filter((l) => l.kind === "issue" && !l.closed).length)} />
      </div>
      <ReportCard projectId={projectId} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <ToolTitle icon={Clock} name="Feuille de temps">Temps réel comparé au temps estimé.</ToolTitle>
            <Button size="sm" variant="primary" onClick={time.create}><Plus /> Saisir du temps</Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {compared.length > 0 && (
              <div className="flex flex-col gap-3">
                {compared.map((t) => (
                  <div key={t.id}>
                    <div className="mb-1 flex justify-between gap-2 text-xs">
                      <span className="truncate text-fg-muted">{t.title}</span>
                      <span className={cn("shrink-0 tabular-nums", t.estimate && t.logged > t.estimate ? "text-danger" : "text-fg-subtle")}>
                        {formatMinutes(t.logged)}{t.estimate ? ` / ${formatMinutes(t.estimate)}` : ""}
                      </span>
                    </div>
                    {t.estimate && <Progress value={Math.round((t.logged / t.estimate) * 100)} tone={t.logged > t.estimate ? "danger" : "accent"} />}
                  </div>
                ))}
              </div>
            )}
            {entries.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-fg-subtle">Saisis le temps passé pour le comparer à tes estimations.</p>
            ) : (
              <ul className={cn("flex max-h-80 flex-col overflow-y-auto", compared.length > 0 && "border-t border-border pt-2")}>
                {entries.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => time.edit(e)} className="flex w-full items-baseline gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-surface-hover cursor-pointer">
                      <span className="w-14 shrink-0 text-[11px] text-fg-subtle">{formatDayShort(e.date)}</span>
                      <span className="min-w-0 flex-1 truncate text-fg">{e.taskTitle ?? "Projet en général"}{e.note && <span className="text-fg-subtle"> · {e.note}</span>}</span>
                      <span className="shrink-0 tabular-nums text-fg-muted">{formatMinutes(e.minutes)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <ToolTitle icon={ScrollText} name="Journal de projet">Décisions, problèmes, changements et leçons apprises.</ToolTitle>
            <Button size="sm" variant="primary" onClick={log.create}><Plus /> Ajouter au journal</Button>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-fg-subtle">Garde une trace des décisions, des problèmes, des changements et des leçons apprises.</p>
            ) : (
              <ul className="flex flex-col">
                {history.map((l) => (
                  <li key={l.id} className="border-b border-border last:border-0">
                    <button type="button" onClick={() => log.edit(l)} className="flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-surface-hover cursor-pointer">
                      <span className="mt-0.5 w-14 shrink-0 text-[11px] text-fg-subtle">{formatDayShort(l.date)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] text-fg">{l.title}</span>
                        {l.detail && <span className="mt-0.5 line-clamp-3 block whitespace-pre-wrap text-xs text-fg-muted">{l.detail}</span>}
                      </span>
                      <Badge tone={l.closed ? "neutral" : PROJECT_LOG_KIND[l.kind].tone}>{PROJECT_LOG_KIND[l.kind].label}{l.closed && " · clos"}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Rapport d'avancement : généré à la demande, à copier ou à garder dans les notes du projet. */
function ReportCard({ projectId }: { projectId: string }) {
  const [report, setReport] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const generate = () =>
    start(async () => {
      const r = await buildReportAction(projectId);
      if (!r.ok) return void toast.error(r.error);
      setReport(r.data!);
    });
  const copy = () =>
    navigator.clipboard.writeText(report!).then(
      () => toast.success("Rapport copié"),
      () => toast.error("Copie impossible, sélectionne le texte à la main"),
    );
  const save = () =>
    start(async () => {
      const r = await createProjectNoteAction(projectId, { title: report!.split("\n")[0], content: report!, kind: "meeting" });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Rapport ajouté aux notes du projet");
      setReport(null);
    });
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex items-center gap-2 text-[13px] font-medium text-fg"><FileText className="size-3.5 text-fg-muted" /> Rapport d&apos;avancement</p>
        <p className="mt-0.5 text-xs text-fg-subtle">Un point complet à envoyer à un partenaire ou à garder : réalisé, à venir, retards, jalons, risques et budget.</p>
      </div>
      <Button onClick={generate} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Générer le rapport</Button>
      <Dialog open={report !== null} onOpenChange={(o) => !o && setReport(null)}>
        {report !== null && (
          <DialogContent wide title="Rapport d'avancement">
            <pre className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-bg-subtle p-4 font-sans text-[13px] leading-6 text-fg-muted">{report}</pre>
            <div className="mt-4 flex justify-end gap-2">
              <Button onClick={save} disabled={pending}><NotebookPen /> Garder dans les notes</Button>
              <Button variant="primary" onClick={copy}><Copy /> Copier</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}
