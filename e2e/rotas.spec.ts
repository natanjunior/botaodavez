import { expect, test } from "@playwright/test";
import { criarJogoE2e } from "./jogador/mesa.ts";

test("rotas abrem por endereço direto", async ({ page }) => {
  const rotas = [
    ["/mesa", "Mesa"],
    ["/mesa/K7M4Q", "Mesa K7M4Q"],
    ["/t/K7M4Q", "Telão K7M4Q"],
  ] as const;
  for (const [endereco, titulo] of rotas) {
    await page.goto(endereco);
    await expect(page.getByRole("heading", { level: 1, name: titulo, exact: true })).toBeVisible();
  }

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ENTRAR NO JOGO", exact: true })).toBeVisible();

  const codigo = await criarJogoE2e();
  await page.goto(`/${codigo}`);
  await expect(page.getByRole("textbox", { name: "NOME" })).toBeVisible();

  await page.goto("/ZZZZZ");
  await expect(page.getByText("Não achamos esse jogo. Confere o código?")).toBeVisible();
});
