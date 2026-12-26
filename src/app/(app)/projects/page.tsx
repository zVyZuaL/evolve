import { Suspense } from "react";
import { FolderKanban } from "lucide-react";
import { getCtx } from "@/server/session";
import { listProjectsWithProgress, type Project } from "@/server/services/projects";
import { listTasks } from "@/server/services/tasks";
import { dayIn } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { NewProjectButton } from "@/components/projects/project-editor";
import { ProjectViewSwitcher, type ProjectView } from "@/components/projects/project-view-switcher";
import { ProjectKanban } from "@/components/projects/project-kanban";
import { ProjectList } from "@/components/projects/project-list";
import { ProjectCalendar } from "@/components/projects/project-calendar";
import { ProjectTimeline } from "@/components/projects/project-timeline";
import { ProjectPortfolio } from "@/components/projects/project-portfolio";
import { getPortfolio } from "@/server/services/pilotage";
import { PROJECT_CATEGORY } from "@/config/labels";

export const metadata = { title: "Projects" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function ProjectsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        title="Projects"
        description="Centralise et pilote tous tes projets"
        actions={
          <Suspense>
            <NewProjectButton />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ProjectsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ProjectsContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCtx();
  const today = dayIn(ctx.tz);
  const viewParam = one(sp.view) as ProjectView | undefined;
  const view: ProjectView = viewParam && ["kanban", "list", "calendar", "timeline", "portfolio"].includes(viewParam) ? viewParam : "kanban";
  const categoryParam = one(sp.category) as Project["category"] | undefined;
  const category = categoryParam && categoryParam in PROJECT_CATEGORY ? categoryParam : undefined;
  const monthParam = one(sp.month);
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);

  const projects = await listProjectsWithProgress(ctx, { includeDone: true, category, today });
  const tasks = view === "calendar" ? await listTasks(ctx, { status: ["todo", "in_progress"], today }) : [];
  const hrefFor = (m: string) => {
    const p = new URLSearchParams({ view: "calendar", month: m });
    if (category) p.set("category", category);
    return `/projects?${p}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <ProjectViewSwitcher />
      {projects.length === 0 ? (
        <EmptyState icon={FolderKanban} title="Aucun projet" description={category ? "Aucun projet dans cette catégorie." : "Crée ton premier projet pour commencer."} />
      ) : view === "kanban" ? (
        <ProjectKanban projects={projects} today={today} />
      ) : view === "list" ? (
        <ProjectList projects={projects} today={today} />
      ) : view === "calendar" ? (
        <ProjectCalendar projects={projects} tasks={tasks} month={month} today={today} hrefFor={hrefFor} />
      ) : view === "portfolio" ? (
        <ProjectPortfolio projects={await getPortfolio(ctx, { category, today })} today={today} />
      ) : (
        <ProjectTimeline projects={projects.filter((p) => p.status !== "done")} today={today} />
      )}
    </div>
  );
}
