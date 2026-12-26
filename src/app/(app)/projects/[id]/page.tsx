import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Flag, History, ListChecks, NotebookPen, Target } from "lucide-react";
import { getCtx } from "@/server/session";
import { NotFoundError, type Ctx } from "@/server/context";
import { getProject, getProjectActivity, listProjectNotes, type ProjectWithProgress } from "@/server/services/projects";
import { listTasks } from "@/server/services/tasks";
import { dayIn, formatDayShort, relativeDay, diffDays, formatMinutes } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { PRIORITY, PROJECT_CATEGORY } from "@/config/labels";
import { TaskRow } from "@/components/tasks/task-row";
import { QuickAddTask } from "@/components/dashboard/quick-add-task";
import { EditProjectButton } from "@/components/projects/project-editor";
import { ProjectNotes } from "@/components/projects/project-notes";
import { DeleteProjectButton, ProjectStatusSelect } from "@/components/projects/project-actions";
import { HealthCard } from "@/components/projects/tools/health-card";
import { ProjectTabs, PROJECT_TABS } from "@/components/projects/tools/project-tabs";
import { ProjectTool } from "@/components/projects/tools/project-tool";
import { getOverviews } from "@/server/services/pilotage";
import { describeActivity, ENTITY_LABELS } from "@/lib/activity";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function ProjectPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh]" />}>
      <ProjectDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ProjectDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const tab = PROJECT_TABS.find((t) => t.value === tabParam)?.value ?? "overview";
  if (!UUID.test(id)) notFound();
  const ctx = await getCtx();
  const today = dayIn(ctx.tz);
  let project;
  try {
    project = await getProject(ctx, id, today);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/projects" className="inline-flex items-center gap-1 text-xs text-fg-subtle hover:text-fg">
          <ArrowLeft className="size-3.5" /> Projets
        </Link>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
              <span className="size-3 shrink-0 rounded-full" style={{ background: project.color ?? "var(--fg-subtle)" }} />
              {project.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
              <Badge>{PROJECT_CATEGORY[project.category]}</Badge>
              <Badge tone={PRIORITY[project.priority].tone}>Priorité {PRIORITY[project.priority].label.toLowerCase()}</Badge>
              {(project.startDate || project.dueDate) && (
                <span className="flex items-center gap-1">
                  <CalendarDays className="size-3.5" />
                  {project.startDate ? formatDayShort(project.startDate) : "?"} → {project.dueDate ? formatDayShort(project.dueDate) : "?"}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ProjectStatusSelect id={project.id} status={project.status} />
            <EditProjectButton project={project} />
            <DeleteProjectButton id={project.id} name={project.name} />
          </div>
        </div>
      </div>

      <ProjectTabs id={project.id} active={tab} />

      {tab === "overview" ? <Overview ctx={ctx} project={project} today={today} /> : <ProjectTool ctx={ctx} projectId={project.id} tab={tab} today={today} />}
    </div>
  );
}

async function Overview({ ctx, project, today }: { ctx: Ctx; project: ProjectWithProgress; today: string }) {
  const [tasks, notes, activity, overviews] = await Promise.all([
    listTasks(ctx, { project: project.id, today }),
    listProjectNotes(ctx, project.id),
    getProjectActivity(ctx, project.id, 40),
    getOverviews(ctx, [project], today),
  ]);
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const closed = tasks.filter((t) => t.status === "done" || t.status === "cancelled");
  const remaining = open.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);
  const daysLeft = project.dueDate ? diffDays(project.dueDate, today) : null;

  return (
    <div className="flex flex-col gap-4">
      <HealthCard id={project.id} overview={overviews.get(project.id)!} today={today} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Target className="size-3.5" /> Objectif final</CardTitle>
          </CardHeader>
          <CardContent>
            <p className={cn("text-sm", project.objective ? "text-fg" : "text-fg-subtle")}>{project.objective || "Aucun objectif défini. Clique sur Modifier pour en ajouter un."}</p>
            {project.description && <p className="mt-3 whitespace-pre-wrap text-[13px] leading-6 text-fg-muted">{project.description}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Progression</CardTitle>
            <span className="text-lg font-semibold tabular-nums">{project.progress} %</span>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Progress value={project.progress} tone={project.progress === 100 ? "success" : "accent"} />
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-fg-subtle">Tâches terminées</dt>
              <dd className="text-right tabular-nums">{project.doneTasks}/{project.totalTasks}</dd>
              <dt className="text-fg-subtle">En retard</dt>
              <dd className={cn("text-right tabular-nums", project.overdueTasks > 0 && "text-danger")}>{project.overdueTasks}</dd>
              <dt className="text-fg-subtle">Travail restant estimé</dt>
              <dd className="text-right tabular-nums">{remaining ? formatMinutes(remaining) : "—"}</dd>
              <dt className="text-fg-subtle">Échéance</dt>
              <dd className={cn("text-right", daysLeft !== null && daysLeft < 0 && project.status !== "done" && "text-danger")}>
                {project.dueDate ? relativeDay(project.dueDate, today) : "—"}
              </dd>
            </dl>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ListChecks className="size-3.5" /> Tâches</CardTitle>
            <span className="text-[11px] text-fg-subtle">{open.length} ouverte{open.length > 1 ? "s" : ""}</span>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <QuickAddTask projects={[]} today={today} defaultWhen="none" projectId={project.id} />
            <div className="flex flex-col gap-0.5">
              {open.length === 0 && <p className="py-6 text-center text-[13px] text-fg-subtle">Aucune tâche ouverte dans ce projet.</p>}
              {open.map((t) => (
                <TaskRow key={t.id} task={t} today={today} showProject={false} focused={t.focusDate === today} />
              ))}
            </div>
            {closed.length > 0 && (
              <details className="border-t border-border pt-2">
                <summary className="cursor-pointer px-2 text-[11px] text-fg-subtle hover:text-fg-muted">
                  {closed.length} terminée{closed.length > 1 ? "s" : ""} ou annulée{closed.length > 1 ? "s" : ""}
                </summary>
                <div className="mt-1 flex flex-col gap-0.5">
                  {closed.map((t) => (
                    <TaskRow key={t.id} task={t} today={today} showProject={false} canFocus={false} />
                  ))}
                </div>
              </details>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><NotebookPen className="size-3.5" /> Notes et documents</CardTitle>
            </CardHeader>
            <CardContent>
              <ProjectNotes projectId={project.id} notes={notes} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><History className="size-3.5" /> Historique</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                {activity.map((a) => (
                  <li key={a.id} className="flex gap-3 text-xs">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-border-strong" />
                    <div className="min-w-0">
                      <p className="text-fg-muted">
                        {a.entityType === "project" ? (
                          <>Projet : {describeActivity(a.action, a.changes).toLowerCase()}</>
                        ) : (
                          <>
                            {ENTITY_LABELS[a.entityType] && `${ENTITY_LABELS[a.entityType]} : `}
                            <span className="text-fg">{a.label ?? "Tâche"}</span> · {describeActivity(a.action, a.changes).toLowerCase()}
                          </>
                        )}
                        {a.actor === "ai" && <Badge tone="accent" className="ml-1.5">IA</Badge>}
                      </p>
                      <p className="text-[10px] text-fg-subtle">
                        {new Date(a.createdAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.tz })}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-fg-subtle">
        <Flag className="size-3" /> Créé le {new Date(project.createdAt).toLocaleDateString("fr-FR", { dateStyle: "long" })}
      </p>
    </div>
  );
}
