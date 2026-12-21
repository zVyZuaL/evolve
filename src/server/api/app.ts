import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError, z } from "zod";
import type { Database } from "../db/client";
import { NotFoundError, type Ctx } from "../context";
import * as tasks from "../services/tasks";
import * as notes from "../services/notes";
import * as habits from "../services/habits";
import { listProjectsWithProgress } from "../services/projects";
import { getDashboard } from "../services/dashboard";
import { getPreferences } from "../services/preferences";
import { taskStatusEnum, priorityEnum, dateStr } from "../validation";

/**
 * API REST v1 : mêmes services que l'interface, donc mêmes règles et même historique.
 * L'authentification est injectée (session Better Auth aujourd'hui, clés d'API demain).
 */
export function createApi(deps: { db: Database; resolveUserId: (req: Request) => Promise<string | null> }) {
  const app = new Hono<{ Variables: { ctx: Ctx } }>().basePath("/api/v1");

  app.use("*", async (c, next) => {
    const userId = await deps.resolveUserId(c.req.raw);
    if (!userId) throw new HTTPException(401, { message: "Non authentifié" });
    const prefs = await getPreferences(deps.db, userId);
    c.set("ctx", { db: deps.db, userId, tz: prefs.timezone });
    await next();
  });

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    if (err instanceof ZodError) return c.json({ error: "Données invalides", issues: err.issues }, 400);
    if (err instanceof NotFoundError) return c.json({ error: err.message }, 404);
    if (err instanceof SyntaxError) return c.json({ error: "JSON invalide" }, 400);
    console.error(err);
    return c.json({ error: "Erreur interne" }, 500);
  });

  const csv = (v?: string) => (v ? v.split(",").filter(Boolean) : undefined);

  app.get("/dashboard", async (c) => c.json(await getDashboard(c.get("ctx"))));

  app.get("/projects", async (c) => c.json({ data: await listProjectsWithProgress(c.get("ctx"), { includeDone: c.req.query("includeDone") === "true" }) }));

  app.get("/tasks", async (c) => {
    const status = z.array(taskStatusEnum).optional().parse(csv(c.req.query("status")));
    const priority = z.array(priorityEnum).optional().parse(csv(c.req.query("priority")));
    const projectId = z.uuid().optional().parse(c.req.query("projectId"));
    return c.json({ data: await tasks.listTasks(c.get("ctx"), { status, priority, projectId }) });
  });
  app.post("/tasks", async (c) => c.json({ data: await tasks.createTask(c.get("ctx"), await c.req.json()) }, 201));
  app.get("/tasks/:id", async (c) => c.json({ data: await tasks.getTask(c.get("ctx"), c.req.param("id")) }));
  app.patch("/tasks/:id", async (c) => c.json({ data: await tasks.updateTask(c.get("ctx"), c.req.param("id"), await c.req.json()) }));
  app.delete("/tasks/:id", async (c) => {
    await tasks.deleteTask(c.get("ctx"), c.req.param("id"));
    return c.body(null, 204);
  });
  app.post("/tasks/:id/complete", async (c) => c.json({ data: await tasks.setTaskDone(c.get("ctx"), c.req.param("id"), true) }));
  app.post("/tasks/:id/reopen", async (c) => c.json({ data: await tasks.setTaskDone(c.get("ctx"), c.req.param("id"), false) }));
  app.post("/tasks/:id/reschedule", async (c) => {
    const { date } = z.object({ date: dateStr.nullable() }).parse(await c.req.json());
    return c.json({ data: await tasks.rescheduleTask(c.get("ctx"), c.req.param("id"), date) });
  });

  app.get("/notes", async (c) => c.json({ data: await notes.listNotes(c.get("ctx")) }));
  app.post("/notes", async (c) => c.json({ data: await notes.createNote(c.get("ctx"), await c.req.json()) }, 201));
  app.delete("/notes/:id", async (c) => {
    await notes.deleteNote(c.get("ctx"), c.req.param("id"));
    return c.body(null, 204);
  });

  app.get("/habits", async (c) => c.json({ data: await habits.listHabitsForDay(c.get("ctx")) }));
  app.put("/habits/:id/log/:date", async (c) => {
    await habits.setHabitDone(c.get("ctx"), c.req.param("id"), true, dateStr.parse(c.req.param("date")));
    return c.body(null, 204);
  });
  app.delete("/habits/:id/log/:date", async (c) => {
    await habits.setHabitDone(c.get("ctx"), c.req.param("id"), false, dateStr.parse(c.req.param("date")));
    return c.body(null, 204);
  });

  return app;
}
