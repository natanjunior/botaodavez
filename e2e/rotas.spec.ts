import { expect, test } from "@playwright/test";
import { criarJogoE2e } from "./jogador/mesa.ts";

test("rotas abrem por endereço direto", async ({ page }) => {
  // sem sessão, a mesa e a lista de jogos mostram o login
  for (const endereco of ["/mesa", "/mesa/K7M4Q"]) {
    await page.goto(endereco);
    await expect(
      page.getByRole("heading", { name: "ENTRAR COMO ORGANIZADOR", exact: true }),
    ).toBeVisible();
  }

  // sem o segredo no fragmento, o link do telão não vale
  await page.goto("/t/K7M4Q");
  await expect(
    page.getByText("Esse link de telão não vale mais. Peça o link novo na mesa.", { exact: true }),
  ).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ENTRAR NO JOGO", exact: true })).toBeVisible();

  const codigo = await criarJogoE2e();
  await page.goto(`/${codigo}`);
  await expect(page.getByRole("textbox", { name: "NOME" })).toBeVisible();

  await page.goto("/ZZZZZ");
  await expect(page.getByText("Não achamos esse jogo. Confere o código?")).toBeVisible();
});
