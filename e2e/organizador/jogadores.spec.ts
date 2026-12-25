/**
 * JOGADORES na mesa de verdade (CEN-18, 19, 64, 65): o robô cai, volta, é tirado e troca de nome, e
 * a mesa aberta acompanha sem recarregar.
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

/** Entra, cria um jogo e abre a mesa dele; devolve o código. */
async function mesaNova(page: Page): Promise<string> {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(page, codigo);
  return codigo;
}

/** "21:40" no fuso desta máquina, o mesmo do navegador (D-77). */
const horaDe = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(ms);

test("CEN-18, 65 · o robô cai: OFFLINE com visto por último às HH:MM; volta: ONLINE sozinho", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  const pedro = await entrarPelaMesa(page, codigo, "Pedro");
  const linha = linhaDoJogador(page, "Pedro");
  await expect(linha.getByText("Online", { exact: true })).toBeVisible();

  const antes = Date.now();
  await pedro.cair();

  await expect(linha.getByText("Offline", { exact: true })).toBeVisible();
  const visto = linha.getByText(/^visto por último às \d{2}:\d{2}$/);
  await expect(visto).toBeVisible();
  // a hora é a da queda (antes e depois: o teste pode cruzar o minuto)
  expect([antes, Date.now()].map((ms) => `visto por último às ${horaDe(ms)}`)).toContain(
    await visto.textContent(),
  );

  await pedro.voltar();

  await expect(linha.getByText("Online", { exact: true })).toBeVisible();
  await expect(visto).toHaveCount(0);
});

test("CEN-19 · TIRAR com a janela tira o robô da lista", async ({ page }) => {
  const codigo = await mesaNova(page);
  const zeca = await entrarPelaMesa(page, codigo, "Zeca");

  await page.getByRole("button", { name: "Tirar Zeca do jogo", exact: true }).click();
  const janela = page.getByRole("alertdialog", { name: "Tirar Zeca do jogo?", exact: true });
  await expect(
    janela.getByText("Zeca sai da sala, mas pode pedir para entrar de novo.", { exact: true }),
  ).toBeVisible();
  await janela.getByRole("button", { name: "TIRAR", exact: true }).click();

  await expect(janela).toHaveCount(0);
  await expect(linhaDoJogador(page, "Zeca")).toHaveCount(0);
  await zeca.esperar((r) => r.tipo === "fora" && r.motivo === "removido");
});

test("CEN-64 · o robô troca de nome e a mesa mostra o novo", async ({ page }) => {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");

  await ana.renomear("Aninha");

  await expect(linhaDoJogador(page, "Aninha")).toBeVisible();
  await expect(linhaDoJogador(page, "Ana")).toHaveCount(0);
  // é o mesmo jogador: a lista não ganhou uma segunda linha
  await expect(
    page.getByRole("group", { name: "JOGADORES", exact: true }).getByRole("listitem"),
  ).toHaveCount(1);
});
