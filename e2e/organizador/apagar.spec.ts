/**
 * CEN-55 de ponta a ponta (spec R1 §8): um jogo com 3 rodadas jogadas por robôs, apagado pelo ⋯ da
 * sidebar; o celular que estava aberto no jogo passa a ver que o jogo não existe.
 */
import { expect, type Page } from "@playwright/test";
import { entrarNoJogo, paginaDoAparelho } from "../comum/apoio-jogo.ts";
import { entrarComoOrganizador, test } from "../comum/apoio-mesa.ts";
import { abrirMesa, criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";

/** A linha do jogo em MEUS JOGOS, achada pelo código no detalhe dela. */
const linhaDoJogo = (page: Page, codigo: string) =>
  page
    .getByRole("list", { name: "MEUS JOGOS", exact: true })
    .getByRole("listitem")
    .filter({ hasText: codigo });

test("CEN-55 · jogo com 3 rodadas: a frase pede as 3 rodadas e o celular aberto vê Não achamos esse jogo", async ({
  page,
  browser,
}) => {
  test.slow();
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const robos = [await criarRobo(codigo, "Ana"), await criarRobo(codigo, "Pedro")];
  for (const robo of robos) {
    await robo.pedir();
    await mesa.aceitar(robo.nome);
  }
  // o celular de quem assiste, aberto no jogo até o fim
  const celular = await paginaDoAparelho(browser);
  await entrarNoJogo(celular, codigo, "Bia");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Bia"));

  await mesa.escalar(["Ana", "Pedro"]);
  for (let numero = 1; numero <= 3; numero++) {
    await mesa.jogar();
    // os dois queimam: a rodada fecha na hora, sem esperar o verde
    await Promise.all(robos.map((robo) => robo.responder({ tipo: "queimou" })));
    await mesa.esperar((r) => r.rodada?.numero === numero && r.rodada.estado === "fechada");
  }
  mesa.fechar();

  await entrarComoOrganizador(page);
  await linhaDoJogo(page, codigo)
    .getByRole("button", { name: /^Mais opções de / })
    .click();
  await page.getByRole("menuitem", { name: "APAGAR", exact: true }).click();
  const janela = page.getByRole("alertdialog");
  await expect(
    janela.getByText("O jogo e as 3 rodadas saem da sua lista. Não dá para desfazer.", {
      exact: true,
    }),
  ).toBeVisible();
  await janela.getByRole("textbox", { name: "Nome ou código do jogo" }).fill(codigo);
  await janela.getByRole("button", { name: "APAGAR", exact: true }).click();
  await expect(linhaDoJogo(page, codigo)).toHaveCount(0);

  await expect(
    celular.getByText("Não achamos esse jogo. Confere o código?", { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
});
