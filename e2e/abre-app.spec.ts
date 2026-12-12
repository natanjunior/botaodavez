import { expect, test } from "@playwright/test";

test("abre o app e mostra a versão", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Botão da Vez 2.1.0" })).toBeVisible();
});

// O build do app traduz light-dark() para navegador antigo; a vitrine usa a versão nativa.
test("CEN-59 · claro e escuro no app", async ({ page }) => {
  const CLARO = "rgb(228, 229, 231)";
  const ESCURO = "rgb(21, 22, 23)";
  const body = page.locator("body");
  const tema = (valor: string) =>
    page.evaluate((v) => document.documentElement.setAttribute("data-theme", v), valor);

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(body).toHaveCSS("background-color", CLARO);
  await tema("dark");
  await expect(body).toHaveCSS("background-color", ESCURO);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(body).toHaveCSS("background-color", ESCURO);
  await tema("light");
  await expect(body).toHaveCSS("background-color", CLARO);
});
