import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

let page: Page;
const dialog = () => page.getByRole("dialog");
const main = () => page.getByRole("main");
const paris = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() + n * 86_400_000));
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/signup");
  await page.getByLabel("Prénom").fill("Lukas");
  await page.getByLabel("Email").fill("calendrier@example.com");
  await page.getByLabel("Mot de passe").fill("motdepasse-solide-42");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/dashboard");
});

test.afterAll(async () => {
  expect(errors).toEqual([]);
  await page.close();
});

test("rendez-vous : ajout, modification, suppression avec annulation", async () => {
  await page.goto(`/calendar?view=day&date=${paris(1)}`);
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  await dialog().getByLabel("Titre").fill("Réunion sponsors");
  await dialog().getByLabel("Date").fill(paris(1));
  await dialog().getByLabel("Début").fill("14:00");
  await dialog().getByLabel("Fin").fill("15:30");
  await dialog().getByLabel("Lieu").fill("Lyon");
  await dialog().getByRole("button", { name: "Ajouter" }).click();
  const block = main().getByRole("button", { name: "Réunion sponsors, 14:00 – 15:30" });
  await expect(block).toBeVisible();

  // Décaler le début garde la durée
  await block.click();
  await dialog().getByLabel("Début").fill("16:00");
  await expect(dialog().getByLabel("Fin")).toHaveValue("17:30");
  await dialog().getByRole("button", { name: "Enregistrer" }).click();
  const moved = main().getByRole("button", { name: "Réunion sponsors, 16:00 – 17:30" });
  await expect(moved).toBeVisible();

  await moved.click();
  await dialog().getByRole("button", { name: "Supprimer" }).click();
  await expect(moved).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(moved).toBeVisible();
});

test("glisser-déposer : l'événement change d'heure et le garde après rechargement", async () => {
  const block = main().getByRole("button", { name: /^Réunion sponsors, / });
  await block.scrollIntoViewIfNeeded();
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y - 10, { steps: 4 });
  await page.mouse.move(box.x + 60, box.y + 20 - 96, { steps: 6 });
  await page.mouse.up();
  await expect(main().getByRole("button", { name: "Réunion sponsors, 14:00 – 15:30" })).toBeVisible();
  await expect(page.getByText(/Déplacé au/)).toBeVisible();
  await page.reload();
  await expect(main().getByRole("button", { name: "Réunion sponsors, 14:00 – 15:30" })).toBeVisible();
});

test("créneau réservé à une tâche, puis tâche terminée depuis le calendrier", async () => {
  await page.request.post("/api/v1/tasks", { data: { title: "Écrire le règlement", estimateMinutes: 90 } });
  await page.goto("/calendar");
  // Les colonnes de la grille restent sous leur jour
  for (const d of await main().locator("[data-column]").evaluateAll((els) => els.map((el) => [(el as HTMLElement).dataset.column, el.getBoundingClientRect().left] as const)))
    expect(Math.abs((await main().locator(`[data-day="${d[0]}"]`).boundingBox())!.x - d[1])).toBeLessThan(1.5);
  await main().getByRole("button", { name: "Réserver un créneau pour « Écrire le règlement »" }).click();
  await expect(dialog().getByLabel("Titre")).toHaveValue("Écrire le règlement");
  await dialog().getByLabel("Date").fill(paris(1));
  await dialog().getByLabel("Début").fill("09:00");
  await expect(dialog().getByLabel("Fin")).toHaveValue("10:30");
  await dialog().getByRole("button", { name: "Réserver", exact: true }).click();
  await expect(dialog()).toHaveCount(0);
  await expect(main().getByRole("button", { name: "Réserver un créneau pour « Écrire le règlement »" })).toHaveCount(0);

  await page.goto(`/calendar?view=day&date=${paris(1)}`);
  await main().getByRole("button", { name: "Écrire le règlement, 09:00 – 10:30" }).click();
  await dialog().getByRole("button", { name: "Tâche terminée" }).click();
  await expect(dialog()).toHaveCount(0);
  const tasks = (await (await page.request.get("/api/v1/tasks?view=done")).json()).data as { title: string }[];
  expect(tasks.map((t) => t.title)).toContain("Écrire le règlement");
});

test("série : une seule date peut être retirée", async () => {
  await page.goto("/calendar?view=day&date=2027-03-22");
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  await dialog().getByLabel("Titre").fill("Cours d'anglais");
  await dialog().getByLabel("Date").fill("2027-03-22");
  await dialog().getByLabel("Début").fill("09:00");
  await dialog().getByLabel("Fin").fill("10:00");
  await dialog().getByLabel("Répétition").selectOption({ label: "Chaque semaine" });
  await dialog().getByRole("button", { name: "Ajouter" }).click();
  await expect(dialog()).toHaveCount(0);
  await page.goto("/calendar?view=month&date=2027-03-01");
  const all = main().getByRole("button", { name: /Cours d'anglais/ });
  await expect(all).toHaveCount(3); // 22 mars, 29 mars et 5 avril
  await all.nth(1).click();
  await dialog().getByRole("button", { name: "Retirer le 29 mars" }).click();
  await expect(all).toHaveCount(2);
  await main().getByRole("button", { name: "Mois : suivant" }).click();
  await expect(main().getByRole("heading", { name: "avril 2027" })).toBeVisible();
});

test("objectif : étapes, progression, atteint", async () => {
  await page.goto("/goals");
  await expect(main().getByText("Aucun objectif défini")).toBeVisible();
  await main().getByRole("button", { name: "Nouvel objectif" }).first().click();
  await dialog().getByLabel("Titre").fill("Décrocher un emploi à l'étranger");
  await dialog().getByLabel("Étapes").fill("Refaire mon CV\nContacter 10 entreprises");
  await dialog().getByLabel("Horizon").selectOption("short");
  await dialog().getByRole("button", { name: "Créer l'objectif" }).click();
  const card = main().getByRole("article", { name: "Décrocher un emploi à l'étranger" });
  await expect(main().getByRole("region", { name: "Court terme" })).toBeVisible();
  await card.getByRole("checkbox", { name: "Refaire mon CV" }).click();
  await expect(card.getByText("50 %")).toBeVisible();
  await card.getByLabel(/Ajouter une étape/).fill("Passer 3 entretiens");
  await card.getByLabel(/Ajouter une étape/).press("Enter");
  await expect(card.getByText("33 %")).toBeVisible();
  await expect(card.getByRole("checkbox")).toHaveCount(3);
  await card.getByRole("button", { name: "Objectif atteint" }).click();
  await expect(main().getByRole("region", { name: "Résultats obtenus" }).getByText("100 %")).toBeVisible();
});

test("habitudes : ajout, jour passé coché, statistiques, arrêt et reprise", async () => {
  await page.goto("/goals?tab=habits&period=month");
  await main().getByRole("button", { name: "Nouvelle habitude" }).click();
  await dialog().getByLabel("Nom").fill("Méditer");
  await dialog().getByRole("button", { name: "Ajouter" }).click();
  await expect(dialog()).toHaveCount(0);
  const row = main().getByRole("row").filter({ hasText: "Méditer" });
  const pressed = row.getByRole("button", { pressed: true });
  await expect(row).toBeVisible();
  const cells = row.getByRole("button", { name: /^Méditer, .* : / }).and(page.locator(":enabled"));
  await cells.last().click();
  await expect(row.getByText("1 j").first()).toBeVisible();
  await page.reload();
  await expect(pressed).toHaveCount(1);
  await expect(main().getByText("Régularité par semaine")).toBeVisible();

  await row.getByRole("button", { name: "Modifier « Méditer »" }).click();
  await dialog().getByRole("button", { name: "Arrêter" }).click();
  await expect(row).toHaveCount(0);
  await main().getByText("Habitudes arrêtées (1)").click();
  await main().getByRole("button", { name: "Reprendre" }).click();
  await expect(pressed).toHaveCount(1);
});

test("mobile : aucune page ne déborde", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const url of ["/calendar", "/calendar?view=day", "/calendar?view=month", "/goals", "/goals?tab=habits", "/goals?tab=habits&period=month"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), url).toBeLessThanOrEqual(0);
  }
  // Toucher un jour du mois ouvre la journée
  await page.goto("/calendar?view=month&date=2027-03-01");
  await main().getByRole("button", { name: /Voir le lundi 22 mars/ }).click();
  await expect(main().getByRole("button", { name: "Cours d'anglais, 09:00 – 10:00" })).toBeVisible();
});
