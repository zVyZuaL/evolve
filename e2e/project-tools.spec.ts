import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

let page: Page;
let projectUrl: string;
const dialog = () => page.getByRole("dialog");
const main = () => page.getByRole("main");
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function openTab(name: string) {
  await page.getByRole("navigation", { name: "Outils du projet" }).getByRole("link", { name }).click();
  await expect(page.getByRole("navigation", { name: "Outils du projet" }).getByRole("link", { name })).toHaveAttribute("aria-current", "page");
}

/** Remplit la fenêtre ouverte (texte, date ou liste) puis valide. */
async function fill(values: Record<string, string | { label: string }>, submit = "Ajouter") {
  for (const [label, value] of Object.entries(values)) {
    const field = dialog().getByLabel(label).first();
    if ((await field.evaluate((el) => el.tagName)) === "SELECT") await field.selectOption(value);
    else await field.fill(String(value));
  }
  await dialog().getByRole("button", { name: submit }).click();
  await expect(dialog()).toHaveCount(0);
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto("/signup");
  await page.getByLabel("Prénom").fill("Lukas");
  await page.getByLabel("Email").fill("outils@example.com");
  await page.getByLabel("Mot de passe").fill("motdepasse-solide-42");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("/projects?view=list");
  await main().getByRole("link", { name: "HAKI Performance" }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
  projectUrl = page.url();
  for (const t of ["Réserver la salle", "Ouvrir les inscriptions", "Imprimer les affiches"]) {
    await page.getByLabel("Titre de la nouvelle tâche").fill(t);
    await page.getByLabel("Titre de la nouvelle tâche").press("Enter");
    await expect(main().getByRole("button", { name: t })).toBeVisible();
  }
});
test.afterAll(async () => page.close());

test("Cadrage : charte et SWOT conservées", async () => {
  await openTab("Cadrage");
  await page.getByLabel("Contexte et enjeux").fill("Première compétition officielle");
  await page.getByLabel("Forces").fill("Communauté engagée");
  await page.getByRole("button", { name: "Enregistrer le cadrage" }).click();
  await expect(page.getByText("Cadrage enregistré")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Contexte et enjeux")).toHaveValue("Première compétition officielle");
  await expect(page.getByLabel("Forces")).toHaveValue("Communauté engagée");
});

test("Planning : dates, dépendances, chemin critique et recalage", async () => {
  await openTab("Planning");
  const plan = async (title: string, start: string, due: string, after?: string) => {
    await main().getByRole("button", { name: title }).first().click();
    if (after) await dialog().getByLabel(after).check();
    await fill({ Début: start, Échéance: due }, "Enregistrer");
  };
  await plan("Réserver la salle", day(0), day(4));
  const gantt = page.getByRole("region", { name: "Diagramme de Gantt" });
  await expect(gantt.getByRole("button", { name: "Réserver la salle", exact: true })).toBeVisible();
  await plan("Ouvrir les inscriptions", day(2), day(6), "Réserver la salle");
  await expect(page.getByText("1 dépendance n'est pas respectée")).toBeVisible();

  // Boucle refusée
  await gantt.getByRole("button", { name: "Réserver la salle", exact: true }).click();
  await dialog().getByLabel("Ouvrir les inscriptions").check();
  await dialog().getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog().getByRole("alert")).toContainText("boucle");
  await dialog().getByRole("button", { name: "Annuler" }).click();

  // Recalage : aperçu puis validation
  await page.getByRole("button", { name: "Recaler le planning" }).click();
  await expect(dialog().getByText("Ouvrir les inscriptions")).toBeVisible();
  await dialog().getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByText("1 dépendance n'est pas respectée")).toHaveCount(0);
  await expect(page.locator("[data-critical]")).toHaveCount(2);
  await gantt.getByRole("button", { name: "Ouvrir les inscriptions", exact: true }).click();
  await expect(dialog().getByLabel("Début")).toHaveValue(day(5));
  await dialog().getByRole("button", { name: "Annuler" }).click();

  // Jalon
  await page.getByRole("button", { name: "Nouveau jalon" }).click();
  await fill({ Jalon: "Inscriptions ouvertes", Date: day(10) });
  await expect(gantt.getByRole("button", { name: "Inscriptions ouvertes" }).first()).toBeVisible();
});

test("Risques : matrice, filtre, modification et annulation d'une suppression", async () => {
  await openTab("Risques");
  await main().getByRole("button", { name: "Ajouter un risque" }).click();
  await fill({ Risque: "Un sponsor se retire", Probabilité: "4", Impact: "5", "Plan d'action": "Garder deux sponsors en réserve" });
  await main().getByRole("button", { name: "Ajouter un risque" }).click();
  await fill({ Risque: "Pluie le jour J", Probabilité: "2", Impact: "2" });
  await expect(main().getByText("20 · Critique")).toBeVisible();
  await main().getByRole("button", { name: /Probabilité 4, impact 5 : 1 risque/ }).click();
  await expect(main().getByText("Pluie le jour J")).toHaveCount(0);
  await main().getByRole("button", { name: "Voir tous les risques" }).click();
  await main().getByRole("button", { name: /Pluie le jour J/ }).click();
  await expect(dialog().getByLabel("Impact")).toHaveValue("2");
  await dialog().getByRole("button", { name: "Supprimer" }).click();
  await expect(main().getByText("Pluie le jour J")).toHaveCount(0);
  await page.locator("[data-sonner-toast]", { hasText: "Élément supprimé" }).getByRole("button", { name: "Annuler" }).click();
  await expect(main().getByText("Pluie le jour J")).toBeVisible();
});

test("Budget : enveloppe, lignes et dépassement", async () => {
  await openTab("Budget");
  await page.getByRole("button", { name: "Modifier l'enveloppe" }).click();
  await fill({ "Montant maximum (€)": "1000" }, "Enregistrer");
  await main().getByRole("button", { name: "Ajouter une ligne" }).click();
  await dialog().getByLabel("Libellé").fill("Location de la salle");
  await dialog().getByLabel("Montant prévu (€)").fill("beaucoup");
  await dialog().getByRole("button", { name: "Ajouter" }).click();
  await expect(dialog().getByRole("alert")).toContainText("écris un montant");
  await fill({ Catégorie: "Logistique", "Montant prévu (€)": "1 200,50", "Montant réel (€)": "300" });
  await expect(main().getByText(/Dépassement de 200,5/)).toBeVisible();
  await main().getByRole("button", { name: "Ajouter une ligne" }).click();
  await fill({ Libellé: "Sponsor principal", Type: "income", "Montant prévu (€)": "2000" });
  await expect(main().getByRole("cell", { name: /Sponsor principal/ })).toBeVisible();
});

test("Équipe : parties prenantes et RACI", async () => {
  await openTab("Équipe");
  await main().getByRole("button", { name: "Ajouter une personne" }).click();
  await fill({ Nom: "Sam", "Rôle dans le projet": "Bénévole", Influence: "2", Intérêt: "5" });
  await expect(main().getByText("Tenir informé").first()).toBeVisible();
  const cell = main().getByLabel("Rôle de Sam pour « Réserver la salle »");
  await cell.selectOption("A");
  await expect(main().getByText("Personne ne réalise cette tâche")).toBeVisible();
  await cell.selectOption("R");
  await expect(main().getByText("Personne ne réalise cette tâche")).toHaveCount(0);
  await page.reload();
  await expect(main().getByLabel("Rôle de Sam pour « Réserver la salle »")).toHaveValue("R");
});

test("Suivi : temps, journal et rapport", async () => {
  await openTab("Suivi");
  await main().getByRole("button", { name: "Saisir du temps" }).click();
  await fill({ Durée: "1h30", Tâche: { label: "Réserver la salle" } });
  await expect(main().getByText("1 h 30").first()).toBeVisible();
  await main().getByRole("button", { name: "Ajouter au journal" }).click();
  await fill({ Titre: "Gymnase municipal retenu" });
  await expect(main().getByText("Gymnase municipal retenu")).toBeVisible();
  await page.getByRole("button", { name: "Générer le rapport" }).click();
  await expect(dialog().getByText(/Un sponsor se retire \(criticité 20\/25\)/)).toBeVisible();
  await dialog().getByRole("button", { name: "Garder dans les notes" }).click();
  await expect(dialog()).toHaveCount(0);
});

test("Vue d'ensemble, portefeuille et Dashboard reflètent le pilotage", async () => {
  await page.goto(projectUrl);
  await expect(main().getByText("En difficulté", { exact: true })).toBeVisible();
  await expect(main().getByText(/Dépassement de budget prévu/).first()).toBeVisible();
  await expect(main().getByText("Rapport d'avancement : HAKI Performance").first()).toBeVisible();
  await page.goto("/projects");
  await page.getByRole("tab", { name: "Portefeuille" }).click();
  await expect(main().getByRole("row").nth(1)).toContainText("HAKI Performance");
  await expect(main().getByRole("row").nth(1)).toContainText("Inscriptions ouvertes");
  await page.goto("/dashboard");
  await expect(main().getByText("Inscriptions ouvertes")).toBeVisible();
});
