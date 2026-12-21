import { expect, test, type Page } from "@playwright/test";

const password = "motdepasse-solide-42";

async function signUp(page: Page, email: string, name = "Lukas") {
  await page.goto("/signup");
  await page.getByLabel("Prénom").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/dashboard");
}

const quickAdd = (page: Page) => page.getByLabel("Titre de la nouvelle tâche");

async function addTask(page: Page, title: string, opts: { priority?: string; project?: string } = {}) {
  await quickAdd(page).fill(title);
  if (opts.priority) await page.getByLabel("Priorité", { exact: true }).selectOption({ label: opts.priority });
  if (opts.project) await page.getByLabel("Projet", { exact: true }).selectOption({ label: opts.project });
  await quickAdd(page).press("Enter");
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("redirige vers la connexion sans session", async ({ page }) => {
  await page.goto("/tasks");
  await expect(page).toHaveURL(/\/login\?next=%2Ftasks/);
});

test("inscription, données de départ et Dashboard complet", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signUp(page, "lukas@example.com");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lukas");
  // Projets et habitudes créés automatiquement
  for (const p of ["HAKI Performance", "Master et mémoire", "Développement professionnel", "Projets personnels", "Améliorer mon anglais"]) {
    await expect(page.getByRole("region", { name: "Vue d'ensemble" }).getByText(p, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /Sport : à faire/ })).toBeVisible();

  // Ajout rapide de tâches
  await addTask(page, "Contacter trois sponsors", { priority: "Urgente", project: "HAKI Performance" });
  await addTask(page, "Préparer la présentation", { priority: "Haute" });
  await addTask(page, "Relire le chapitre 2", { project: "Master et mémoire" });
  await expect(page.getByText("3 tâches", { exact: false }).first()).toBeVisible();

  // Choisir une priorité via les suggestions : la plus urgente est proposée en premier
  await page.getByRole("button", { name: "Choisir une priorité" }).first().click();
  const firstSuggestion = page.getByRole("menuitem").first();
  await expect(firstSuggestion).toContainText("Contacter trois sponsors");
  await firstSuggestion.click();
  await expect(page.getByText("1/3")).toBeVisible();

  // Terminer une tâche : la progression du projet HAKI passe à 100 %
  await page.getByRole("checkbox", { name: "Terminer « Contacter trois sponsors »" }).click();
  await expect(page.getByText("1/1 · 100 %")).toBeVisible();
  await expect(page.getByText("0/3")).toBeVisible();
  await expect(page.getByText("1 terminée aujourd'hui")).toBeVisible();

  // Habitude cochée, persistée après rechargement
  await page.getByRole("button", { name: "Sport : à faire" }).click();
  await expect(page.getByRole("button", { name: "Sport : fait" })).toBeVisible();

  // Note rapide
  await page.getByLabel("Nouvelle note rapide").fill("Appeler le club samedi");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Appeler le club samedi")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Sport : fait" })).toBeVisible();
  await expect(page.getByText("Appeler le club samedi")).toBeVisible();
  await expect(page.getByText("1/1 · 100 %")).toBeVisible();

  // Reporter à demain : la tâche quitte la liste du jour
  const row = page.locator("div.group", { hasText: "Relire le chapitre 2" }).first();
  await row.hover();
  await row.getByRole("button", { name: "Planifier" }).click();
  await page.getByRole("menuitem", { name: /Demain/ }).click();
  await expect(page.getByRole("region", { name: "Aujourd'hui" }).getByText("Relire le chapitre 2", { exact: true })).toHaveCount(0);

  // Supprimer puis annuler
  const row2 = page.locator("div.group", { hasText: "Préparer la présentation" }).first();
  await row2.hover();
  await row2.getByRole("button", { name: "Supprimer" }).click();
  const todayRegion = page.getByRole("region", { name: "Aujourd'hui" });
  await expect(todayRegion.getByText("Préparer la présentation", { exact: true })).toHaveCount(0);
  await page.locator("[data-sonner-toast]", { hasText: "Tâche supprimée" }).getByRole("button", { name: "Annuler" }).click();
  await expect(todayRegion.getByText("Préparer la présentation", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Préparer la présentation", { exact: true })).toBeVisible();

  // Productivité : au moins une tâche terminée cette semaine
  await expect(page.getByText("terminée", { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
  await page.screenshot({ path: "test-results/dashboard.png", fullPage: true });
});

test("l'API v1 utilise la même session", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("lukas@example.com");
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/dashboard");
  const res = await page.request.get("/api/v1/tasks?status=todo");
  expect(res.status()).toBe(200);
  const { data } = await res.json();
  expect(data.map((t: { title: string }) => t.title)).toEqual(expect.arrayContaining(["Préparer la présentation", "Relire le chapitre 2"]));
});

test("cloisonnement : un autre compte ne voit rien", async ({ page }) => {
  await signUp(page, "autre@example.com", "Camille");
  await expect(page.getByText("Contacter trois sponsors")).toHaveCount(0);
  await expect(page.getByText("Appeler le club samedi")).toHaveCount(0);
});

test("étape 2 toujours fonctionnelle : navigation, palette, raccourcis, déconnexion", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("lukas@example.com");
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/dashboard");
  await expect(quickAdd(page)).toBeVisible();
  await page.waitForLoadState("networkidle");

  await page.keyboard.press("Control+k");
  await expect(page.getByPlaceholder("Rechercher une page ou une commande…")).toBeFocused();
  await page.keyboard.type("calend");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/calendar$/);

  await page.keyboard.press("g");
  await page.keyboard.press("d");
  await expect(page).toHaveURL(/\/dashboard$/);

  await expect(quickAdd(page)).toBeVisible();
  await page.keyboard.press("n");
  await expect(quickAdd(page)).toBeFocused();
  await quickAdd(page).blur();

  await page.keyboard.press("[");
  await expect(page.locator("aside")).toHaveClass(/w-\[60px\]/);
  await page.keyboard.press("[");

  await page.getByRole("button", { name: "Menu du compte" }).first().click();
  await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("mauvais mot de passe @mobile", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("lukas@example.com");
  await page.getByLabel("Mot de passe").fill("faux-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Email ou mot de passe incorrect.")).toBeVisible(); // ("Email ou mot de passe incorrect.");
});

test("Dashboard sur mobile @mobile", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("lukas@example.com");
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeVisible();
  await expect(quickAdd(page)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: "test-results/dashboard-mobile.png", fullPage: true });
});
