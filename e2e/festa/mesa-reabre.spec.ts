/**
 * CEN-42 de ponta a ponta (spec R1 §8): a mesa de verdade fecha no meio da rodada e reabre, no
 * mesmo navegador, antes do fim; ela vê a rodada em andamento e depois o resultado.
 */
import { expect, type Page } from "@playwright/test";
import { noBotao } from "../comum/apoio-jogo.ts";
import { abrirMesaNaPagina, entrarComoOrganizador, test } from "../comum/apoio-mesa.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { tecla, titulo } from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

const casas = (page: Page) => page.locator(".rodada-fileira > .rodada-casa");

test("CEN-42 · a mesa fecha no meio da rodada e reabre antes do fim: rodada em andamento e depois o resultado", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const mesa = await pessoa(browser, "mesa");
  await entrarComoOrganizador(mesa);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(mesa, codigo);
  const celulares: Page[] = [];
  for (const nome of ["Ana", "Pedro"]) {
    const page = await pessoa(browser, "celular");
    await celularEntra(page, codigo, nome);
    await mesaAceita(mesa, nome);
    await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
    celulares.push(page);
  }
  const [ana, pedro] = celulares as [Page, Page];
  for (const nome of ["Ana", "Pedro"]) await tecla(mesa, `ESCALAR ${nome}`).click();
  await expect(tecla(mesa, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");

  // no amarelo, a mesa fecha a aba
  const amarelo = noBotao(ana, "ESPERA");
  await tecla(mesa, "JOGAR").click();
  await expect(tecla(mesa, "PARAR")).toBeVisible();
  await amarelo;
  const contexto = mesa.context();
  await mesa.close();

  // reabre no mesmo navegador (a sessão continua): a rodada em andamento, com PARAR na casa 2
  const deNovo = await contexto.newPage();
  await deNovo.goto(`/mesa/${codigo}`);
  await expect(deNovo.getByRole("heading", { level: 2, name: /^RODADA/ })).toBeVisible();
  await expect(
    casas(deNovo).nth(1).getByRole("button", { name: "PARAR", exact: true }),
  ).toBeVisible();
  await expect(titulo(deNovo)).toHaveCount(0);

  // os celulares respondem, e a mesa reaberta vê o resultado
  await Promise.all([
    noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 }),
    noBotao(pedro, "JÁ!", { tocar: true, prazoMs: 15_000 }),
  ]);
  await expect(titulo(deNovo)).toHaveText(/^(ANA|PEDRO) VENCEU!$|^EMPATE!$/, { timeout: 15_000 });
  await expect(tecla(deNovo, "PARAR")).toHaveCount(0);
  await expect(
    deNovo.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true }).getByRole("listitem"),
  ).toHaveCount(2);
});
