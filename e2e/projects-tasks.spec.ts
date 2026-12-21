import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

const email = "etape4@example.com";
const password = "motdepasse-solide-42";
let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto("/signup");
  await page.getByLabel("Prénom").fill("Lukas");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/dashboard");
});

test.afterAll(async () => page.close());

const dialog = () => page.getByRole("dialog");

async function drag(from: ReturnType<Page["locator"]>, to: ReturnType<Page["locator"]>) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 5 });
  await page.mouse.move(b.x + b.width / 2, b.y + 40, { steps: 15 });
  await page.mouse.up();
}

test("Tasks : création complète, édition, filtres et vues", async () => {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Nouvelle tâche" }).click();
  await dialog().getByLabel("Titre").fill("Rédiger le dossier sponsors");
  await dialog().getByLabel("Description").fill("Inclure les tarifs 2027");
  await dialog().getByLabel("Priorité").selectOption("urgent");
  await dialog().getByLabel("Échéance").fill("2026-12-10");
  await dialog().getByLabel("Projet").selectOption({ label: "HAKI Performance" });
  await dialog().getByLabel("Catégorie").fill("Sponsoring");
  await dialog().getByLabel("Temps estimé").selectOption("90");
  await dialog().getByLabel("Répétition").selectOption({ label: "Chaque semaine" });
  await dialog().getByRole("button", { name: "Créer la tâche" }).click();
  await expect(dialog()).toHaveCount(0);

  // En retard (échéance passée) : visible dans Aujourd'hui et En retard
  const list = page.getByRole("main");
  await expect(list.getByRole("button", { name: "Rédiger le dossier sponsors" })).toBeVisible();
  await expect(list.locator("span", { hasText: "1 h 30" })).toBeVisible();
  await expect(list.locator("span", { hasText: "HAKI Performance" })).toBeVisible();
  await expect(list.getByText("#Sponsoring")).toBeVisible();
  await page.getByRole("tab", { name: /En retard/ }).click();
  await expect(page).toHaveURL(/view=overdue/);
  await expect(list.getByRole("button", { name: "Rédiger le dossier sponsors" })).toBeVisible();

  // Édition : clic sur le titre
  await list.getByRole("button", { name: "Rédiger le dossier sponsors" }).click();
  await expect(dialog().getByLabel("Description")).toHaveValue("Inclure les tarifs 2027");
  await dialog().getByLabel("Titre").fill("Dossier sponsors v2");
  await expect(dialog().getByLabel("Projet")).toHaveValue(/[0-9a-f-]{36}/);
  await dialog().getByRole("button", { name: "Enregistrer" }).click();
  await expect(list.getByRole("button", { name: "Dossier sponsors v2" })).toBeVisible();
  await expect(list.locator("span", { hasText: "HAKI Performance" })).toBeVisible();

  // Historique visible dans l'éditeur
  await list.getByRole("button", { name: "Dossier sponsors v2" }).click();
  await dialog().getByRole("button", { name: "Voir l'historique" }).click();
  await expect(dialog().getByText("Modifiée : titre")).toBeVisible();
  await dialog().getByRole("button", { name: "Annuler" }).click();

  // Autres tâches pour les filtres
  await page.getByRole("tab", { name: /Sans date/ }).click();
  for (const t of ["Lire 20 pages", "Réviser vocabulaire anglais", "Ranger le bureau"]) {
    await page.getByLabel("Titre de la nouvelle tâche").fill(t);
    await page.getByLabel("Titre de la nouvelle tâche").press("Enter");
    await expect(list.getByRole("button", { name: t })).toBeVisible();
  }

  // Toutes + filtre priorité + recherche + projet
  await page.getByRole("tab", { name: /Toutes/ }).click();
  await page.getByRole("button", { name: "Urgente", exact: true }).click();
  await expect(page).toHaveURL(/priority=urgent/);
  await expect(list.getByRole("button", { name: "Dossier sponsors v2" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Lire 20 pages" })).toHaveCount(0);
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await page.getByLabel("Rechercher une tâche").fill("anglais");
  await expect(page).toHaveURL(/q=anglais/);
  await expect(list.getByRole("button", { name: "Réviser vocabulaire anglais" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Lire 20 pages" })).toHaveCount(0);
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await page.getByLabel("Filtrer par projet").selectOption({ label: "HAKI Performance" });
  await expect(list.getByRole("button", { name: "Lire 20 pages" })).toHaveCount(0);
  await expect(list.getByRole("button", { name: "Dossier sponsors v2" })).toBeVisible();
  // Les filtres survivent au rechargement (URL)
  await page.reload();
  await expect(page.getByLabel("Filtrer par projet")).not.toHaveValue("");
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
});

test("Tasks : planification intelligente avec validation", async () => {
  await page.goto("/tasks?view=nodate");
  await expect(page.getByRole("main").getByRole("button", { name: "Lire 20 pages", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Planifier ma semaine" }).click();
  await expect(dialog().getByText("Rien n'est modifié avant ta validation")).toBeVisible();
  // Retirer une tâche du planning proposé
  await dialog().getByRole("button", { name: "Retirer « Ranger le bureau » du planning" }).click();
  await dialog().getByRole("button", { name: /Appliquer/ }).click();
  await expect(dialog()).toHaveCount(0);
  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Lire 20 pages" })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Ranger le bureau" })).toBeVisible();
});

test("Tasks : vue semaine et glisser-déposer", async () => {
  await page.goto("/tasks?view=week");
  const columns = page.getByRole("main").locator("section[aria-label]");
  await expect(columns).toHaveCount(7);
  const task = page.getByRole("button", { name: "Déplacer « Lire 20 pages »" });
  await expect(task).toBeVisible();
  const target = columns.nth(6); // dimanche
  await drag(task, target);
  await expect(target.getByRole("button", { name: "Lire 20 pages", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("main").locator("section[aria-label]").nth(6).getByRole("button", { name: "Lire 20 pages", exact: true })).toBeVisible();
});

test("Projects : création, fiche, tâches, notes, historique", async () => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Nouveau projet" }).click();
  await dialog().getByLabel("Nom").fill("Compétition HAKI 2027");
  await dialog().getByLabel("Objectif final").fill("200 participants et 3 sponsors");
  await dialog().getByLabel("Catégorie").selectOption("entrepreneurial");
  await dialog().getByLabel("Statut").selectOption("in_progress");
  await dialog().getByLabel("Date de début").fill("2026-12-01");
  await dialog().getByLabel("Échéance").fill("2027-03-15");
  await dialog().getByRole("button", { name: "Créer le projet" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Compétition HAKI 2027" })).toBeVisible();
  await expect(page.getByText("200 participants et 3 sponsors")).toBeVisible();

  // Tâches du projet
  for (const t of ["Réserver la salle", "Contacter 3 sponsors"]) {
    await page.getByLabel("Titre de la nouvelle tâche").fill(t);
    await page.getByLabel("Titre de la nouvelle tâche").press("Enter");
    await expect(page.getByRole("main").getByRole("button", { name: t })).toBeVisible();
  }
  await page.getByRole("checkbox", { name: "Terminer « Réserver la salle »" }).click();
  await expect(page.getByText("50 %").first()).toBeVisible();
  await expect(page.getByText("1/2")).toBeVisible();

  // Note et document
  await page.getByLabel("Titre", { exact: true }).fill("Réunion de lancement");
  await page.getByLabel("Contenu").fill("Date retenue : 15 mars");
  await page.getByRole("button", { name: "Ajouter la note" }).click();
  await expect(page.getByText("Date retenue : 15 mars")).toBeVisible();
  await page.getByRole("button", { name: "Document / lien" }).click();
  await page.getByLabel("Titre", { exact: true }).fill("Budget prévisionnel");
  await page.getByLabel("Adresse du document").fill("https://docs.example.com/budget");
  await page.getByRole("button", { name: "Ajouter le document" }).click();
  await expect(page.getByRole("link", { name: /Budget prévisionnel/ })).toHaveAttribute("href", "https://docs.example.com/budget");

  // Historique : création du projet et des tâches
  const history = page.locator("ol");
  await expect(history.getByText("Réserver la salle").first()).toBeVisible();
  await expect(history.getByText(/Projet : créée/)).toBeVisible();

  // Modification
  await page.getByRole("button", { name: "Modifier" }).click();
  await dialog().getByLabel("Priorité").selectOption("urgent");
  await dialog().getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Priorité urgente")).toBeVisible();

  // La progression apparaît sur le Dashboard
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Vue d'ensemble" }).getByText("Compétition HAKI 2027")).toBeVisible();
});

test("Projects : 4 vues et Kanban", async () => {
  await page.goto("/projects");
  const main = page.getByRole("main");
  // Kanban
  const paused = main.getByRole("region", { name: "En pause" });
  const card = main.getByRole("link", { name: /Projets personnels/ });
  await drag(card, paused);
  await expect(paused.getByRole("link", { name: /Projets personnels/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("main").getByRole("region", { name: "En pause" }).getByRole("link", { name: /Projets personnels/ })).toBeVisible();

  // Liste triable
  await page.getByRole("tab", { name: "Liste" }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(main.getByRole("table")).toBeVisible();
  await main.getByRole("button", { name: "Projet", exact: true }).click();
  await expect(main.getByRole("row").nth(1)).toContainText("Améliorer mon anglais");

  // Calendrier (mars 2027 : échéance du projet)
  await page.goto("/projects?view=calendar&month=2027-03");
  await expect(page.getByText("mars 2027")).toBeVisible();
  await expect(page.getByRole("link", { name: "Compétition HAKI 2027" }).first()).toBeVisible();

  // Chronologie
  await page.goto("/projects?view=timeline");
  await expect(page.getByRole("main").getByRole("link", { name: "Compétition HAKI 2027" }).first()).toBeVisible();

  // Filtre catégorie
  await page.goto("/projects?view=list");
  await page.getByLabel("Filtrer par catégorie").selectOption("academic");
  await expect(page.getByRole("main").getByRole("link", { name: "Master et mémoire" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Compétition HAKI 2027" })).toHaveCount(0);
});

test("Projects : suppression puis annulation", async () => {
  await page.goto("/projects?view=list");
  await page.getByRole("main").getByRole("link", { name: "Améliorer mon anglais" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Supprimer le projet" }).click();
  await dialog().getByRole("button", { name: "Supprimer" }).click();
  await page.waitForURL(/\/projects$/);
  await expect(page.getByRole("main").getByRole("link", { name: /Améliorer mon anglais/ })).toHaveCount(0);
  await page.locator("[data-sonner-toast]", { hasText: "Projet supprimé" }).getByRole("button", { name: "Annuler" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Améliorer mon anglais" })).toBeVisible();
});

test("Palette : nouvelle tâche depuis n'importe quelle page", async () => {
  await page.goto("/projects");
  await expect(page.getByRole("button", { name: "Nouveau projet" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Nouvelle tâche");
  await page.keyboard.press("Enter");
  await expect(dialog().getByRole("heading", { name: "Nouvelle tâche" })).toBeVisible();
  await dialog().getByLabel("Titre").fill("Depuis la palette");
  await dialog().getByRole("button", { name: "Créer la tâche" }).click();
  await page.goto("/tasks?view=nodate");
  await expect(page.getByRole("main").getByRole("button", { name: "Depuis la palette" })).toBeVisible();
});
