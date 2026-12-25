import { expect, test } from "@playwright/test";

test("rotas vazias abrem por endereço direto", async ({ page }) => {
  const rotas = [
    ["/K7M4Q", "Jogo K7M4Q"],
    ["/mesa", "Mesa"],
    ["/mesa/K7M4Q", "Mesa K7M4Q"],
    ["/t/K7M4Q", "Telão K7M4Q"],
  ] as const;
  for (const [endereco, titulo] of rotas) {
    await page.goto(endereco);
    await expect(page.getByRole("heading", { level: 1, name: titulo, exact: true })).toBeVisible();
  }
});
