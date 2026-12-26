import { beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb, type Database } from "../db/client";
import { user } from "../db/schema";
import { seedNewUser } from "../services/seed";
import { createApi } from "./app";

let db: Database;
let api: ReturnType<typeof createApi>;
const call = (path: string, init?: RequestInit & { as?: string }) =>
  api.fetch(new Request(`http://x/api/v1${path}`, { ...init, headers: { "content-type": "application/json", "x-user": init?.as ?? "u1" } }));

beforeAll(async () => {
  db = await createMigratedDb({ dataDir: "memory" });
  await db.insert(user).values([{ id: "u1", name: "L", email: "l@x.io" }]);
  await seedNewUser(db, "u1");
  api = createApi({ db, resolveUserId: async (r) => (r.headers.get("x-user") === "anon" ? null : r.headers.get("x-user")) });
});

describe("API v1", () => {
  it("refuse sans authentification", async () => {
    expect((await call("/tasks", { as: "anon" })).status).toBe(401);
  });

  it("crée, liste, modifie, termine et supprime une tâche", async () => {
    const created = await call("/tasks", { method: "POST", body: JSON.stringify({ title: "Via API", priority: "high" }) });
    expect(created.status).toBe(201);
    const { data: t } = await created.json();

    const list = await (await call("/tasks?status=todo&priority=high")).json();
    expect(list.data.map((x: { id: string }) => x.id)).toContain(t.id);

    const patched = await (await call(`/tasks/${t.id}`, { method: "PATCH", body: JSON.stringify({ title: "Renommée" }) })).json();
    expect(patched.data.title).toBe("Renommée");

    const done = await (await call(`/tasks/${t.id}/complete`, { method: "POST" })).json();
    expect(done.data.task.status).toBe("done");

    expect((await call(`/tasks/${t.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(`/tasks/${t.id}`)).status).toBe(404);
  });

  it("valide les données", async () => {
    expect((await call("/tasks", { method: "POST", body: JSON.stringify({ title: "" }) })).status).toBe(400);
    expect((await call("/tasks?priority=enorme")).status).toBe(400);
    expect((await call("/tasks", { method: "POST", body: "{pas du json" })).status).toBe(400);
  });

  it("renvoie le dashboard et les projets de départ", async () => {
    const d = await (await call("/dashboard")).json();
    expect(d.projects.length).toBe(5);
    const h = await (await call("/habits")).json();
    expect(h.data.length).toBe(6);
  });

  it("expose les outils de pilotage d'un projet", async () => {
    const [p] = (await (await call("/projects")).json()).data;
    const created = await call(`/projects/${p.id}/risks`, { method: "POST", body: JSON.stringify({ title: "Retard", probability: 4 }) });
    expect(created.status).toBe(201);
    const { data: r } = await created.json();
    const patched = await (await call(`/risks/${r.id}`, { method: "PATCH", body: JSON.stringify({ impact: 5 }) })).json();
    expect(patched.data).toMatchObject({ probability: 4, impact: 5 });
    expect((await (await call(`/projects/${p.id}/risks`)).json()).data).toHaveLength(1);
    expect((await call(`/risks/${r.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(`/projects/${p.id}/planning`)).status).toBe(200);
    expect((await call("/projects/pas-un-id/planning")).status).toBe(400);
    expect((await (await call("/portfolio")).json()).data).toHaveLength(5);
  });

  it("expose le calendrier et les objectifs", async () => {
    const post = (path: string, data: unknown) => call(path, { method: "POST", body: JSON.stringify(data) });
    const { data: e } = await (await post("/events", { title: "Réunion", date: "2027-02-01", startTime: "10:00", endTime: "11:00" })).json();
    const list = async () => (await (await call("/events?from=2027-02-01T00:00:00Z&to=2027-02-02T00:00:00Z")).json()).data;
    expect(await list()).toHaveLength(1);
    expect((await call(`/events/${e.id}`, { method: "DELETE" })).status).toBe(204);
    expect(await list()).toHaveLength(0);
    expect((await post("/events", { title: "Sans heure", date: "2027-02-01" })).status).toBe(400);
    const { data: g } = await (await post("/goals", { title: "Courir un semi" })).json();
    expect((await post(`/goals/${g.id}/steps`, { title: "Courir 10 km", done: true })).status).toBe(201);
    expect((await (await call("/goals")).json()).data[0].progress).toBe(100);
    expect((await post("/habits", { name: "Courir", frequency: "weekly", target: 3 })).status).toBe(201);
  });
});
