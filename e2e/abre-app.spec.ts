import { expect, test } from "@playwright/test";

test("abre o app e mostra o card CÓDIGO DO JOGO", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "CÓDIGO DO JOGO", exact: true })).toBeVisible();
});

test("CEN-59 · claro e escuro no app", async ({ page }) => {
  const CLARO = "rgb(191, 170, 136)";
  const ESCURO = "rgb(44, 46, 50)";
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

test("tom aninhado vale dentro dele, e não só na raiz", async ({ page }) => {
  await page.goto("/");
  const fundos = await page.evaluate(() =>
    (["bege", "chumbo"] as const).map((corpo) => {
      document.documentElement.setAttribute("data-theme", corpo === "bege" ? "dark" : "light");
      const caixa = document.createElement("div");
      caixa.dataset.corpo = corpo;
      caixa.style.background = "var(--fundo)";
      document.body.append(caixa);
      const cor = getComputedStyle(caixa).backgroundColor;
      caixa.remove();
      return cor;
    }),
  );
  expect(fundos).toEqual(["rgb(191, 170, 136)", "rgb(44, 46, 50)"]);
});
