import { expect, test } from "@playwright/test";

test("abre o app e mostra a versão", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Botão da Vez 2.1.0" })).toBeVisible();
});
