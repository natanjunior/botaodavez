/**
 * PEDIDOS PARA ENTRAR na mesa de verdade (CEN-06, 15, 17, 61, 62): o robô pede pelo WebSocket como
 * o celular pediria, e a mesa responde pelas teclas da tela.
 */
import { expect, type Page } from "@playwright/test";
import { criarJogoE2e } from "../jogador/mesa.ts";
import {
  abrirMesaNaPagina,
  entrarComoOrganizador,
  entrarPelaMesa,
  linhaDoJogador,
  test,
} from "./apoio-mesa.ts";
import { criarRobo } from "./robo.ts";

/** Entra, cria um jogo e abre a mesa dele; devolve o código. */
async function mesaNova(page: Page): Promise<string> {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(page, codigo);
  return codigo;
}

const tecla = (page: Page, nome: string) => page.getByRole("button", { name: nome, exact: true });

const tituloDosPedidos = (page: Page) =>
  page.getByRole("heading", { level: 2, name: /^PEDIDOS PARA ENTRAR/ });

/** A linha do jogador no PLACAR. */
const noPlacar = (page: Page, nome: string) =>
  page
    .getByRole("list", { name: "PLACAR", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

test("CEN-06, 61 · o pedido de um robô aparece e ACEITAR o leva para JOGADORES com ONLINE", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  const ana = await criarRobo(codigo, "Ana");
  await ana.pedir();

  await expect(tituloDosPedidos(page)).toHaveText("PEDIDOS PARA ENTRAR · 1");
  await expect(tecla(page, "RECUSAR Ana")).toBeVisible();
  await tecla(page, "ACEITAR Ana").click();

  await expect(linhaDoJogador(page, "Ana").getByText("Online", { exact: true })).toBeVisible();
  await expect(tituloDosPedidos(page)).toHaveCount(0);
  await ana.esperar((r) => r.tipo === "jogo");
});

test("CEN-62 · RECUSAR some com o pedido", async ({ page }) => {
  const codigo = await mesaNova(page);
  const fulano = await criarRobo(codigo, "Fulano");
  await fulano.pedir();

  await tecla(page, "RECUSAR Fulano").click();

  await expect(tituloDosPedidos(page)).toHaveCount(0);
  await expect(tecla(page, "ACEITAR Fulano")).toHaveCount(0);
  await expect(linhaDoJogador(page, "Fulano")).toHaveCount(0);
  await fulano.esperar((r) => r.tipo === "recusado");
});

test("CEN-15 · com a Tia Rosa antiga tirada, o pedido da nova aparece e entra com 0 vitórias", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  const antiga = await entrarPelaMesa(page, codigo, "Tia Rosa");
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  // a antiga ganha uma rodada, para haver vitória que não pode passar para a nova
  await tecla(page, "ESCALAR Tia Rosa").click();
  await tecla(page, "ESCALAR Ana").click();
  await tecla(page, "JOGAR").click();
  await antiga.responder({ tipo: "tempo", ms: 300 });
  await ana.responder({ tipo: "naoApertou" });
  await expect(noPlacar(page, "Tia Rosa")).toContainText("1 vitória");

  await tecla(page, "Tirar Tia Rosa do jogo").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "TIRAR", exact: true }).click();
  await expect(linhaDoJogador(page, "Tia Rosa")).toHaveCount(0);

  await entrarPelaMesa(page, codigo, "Tia Rosa");

  await expect(noPlacar(page, "Tia Rosa")).toContainText("0 vitórias");
});

test("CEN-17 · pedido no meio da rodada aparece, é aceito e não entra na rodada", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  await entrarPelaMesa(page, codigo, "Ana");
  await entrarPelaMesa(page, codigo, "Bia");
  await tecla(page, "ESCALAR Ana").click();
  await tecla(page, "ESCALAR Bia").click();
  await tecla(page, "JOGAR").click();
  await expect(tecla(page, "PARAR")).toBeVisible();

  const zeca = await entrarPelaMesa(page, codigo, "Zeca");

  const escalados = page.getByRole("list", { name: "ESCALADOS", exact: true });
  await expect(escalados.getByRole("listitem")).toHaveCount(2);
  await expect(escalados.getByTitle("Zeca", { exact: true })).toHaveCount(0);
  // a rodada segue, e ele assiste: não está entre os escalados
  await zeca.esperar(
    (r) =>
      r.tipo === "jogo" &&
      r.eu !== null &&
      r.rodada?.estado === "emAndamento" &&
      !r.rodada.escalados.includes(r.eu),
  );
  // e pode ser escalado a partir da próxima
  await tecla(page, "PARAR").click();
  await tecla(page, "ESCALAR Zeca").click();
  await expect(tecla(page, "REMOVER Zeca")).toBeVisible();
  await expect(escalados.getByTitle("Zeca", { exact: true })).toBeVisible();
});
