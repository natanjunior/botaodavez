/** Os seletores e gestos de tela que os specs do jogador e da mesa dividem. */
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * O verde sai do relógio do próprio celular (1,5 s de amarelo) e dura 10 s; com vários WebKit
 * abertos o quadro atrasa, e os 5 s padrão do `expect` não bastam.
 */
const PRAZO_DO_VERDE_MS = 8000;

/**
 * O título do display (mesa, telão e as mensagens do celular). A região viva do display repete o
 * título: vale o que está à vista. O resultado do celular é o `painelDoCard`.
 */
export const titulo = (page: Page): Locator => page.locator(".mensagem-titulo");

export const apoio = (page: Page): Locator => page.locator(".mensagem-apoio");

/** Uma tecla da página pelo nome inteiro. */
export const tecla = (page: Page, nome: string): Locator =>
  page.getByRole("button", { name: nome, exact: true });

export const escalados = (page: Page): Locator =>
  page.getByRole("list", { name: "ESCALADOS", exact: true });

/** A minha linha da ORDEM DE CHEGADA no card da rodada do celular: a destacada (D-26). */
export const minhaLinha = (page: Page): Locator =>
  page
    .locator(".card-rodada")
    .getByRole("list", { name: "ORDEM DE CHEGADA", exact: true })
    .locator("li.lista-destaque");

/**
 * O título do painel do resultado no card do celular: "FER VENCEU!", "EMPATE!", "NINGUÉM VENCEU",
 * "RODADA PARADA". Quem ganhou não tem painel (N14).
 */
export const painelDoCard = (page: Page): Locator => page.locator(".card-rodada .mensagem-titulo");

/** O tempo do vencedor, no painel. */
export const tempoDoPainel = (page: Page): Locator =>
  page.locator(".card-rodada .mensagem-valor .sr-only");

/** "Ana × Pedro vão disputar" no card do celular. */
export const confrontoDoCard = (page: Page): Locator => page.locator(".card-rodada-confronto");

/** A luz RECONECTANDO do card do jogo do celular (no lugar do aviso "Reconectando…"). */
export const reconectando = (page: Page): Locator =>
  page.locator(".card-jogo").getByText("RECONECTANDO", { exact: true });

/** Toca a tecla do avatar ("Menu de <nome>") e devolve o painel aberto. */
export async function abrirMenu(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: /^Menu de / }).click();
  const painel = page.getByRole("dialog");
  await expect(painel).toBeVisible();
  return painel;
}

/** Uma tecla do painel do avatar pelo nome inteiro. */
export const noMenu = (page: Page, nome: string): Locator =>
  page.getByRole("dialog").getByRole("button", { name: nome, exact: true });

/** Espera o botão da rodada do celular ficar verde. */
export async function esperarVerde(page: Page): Promise<void> {
  await expect(tecla(page, "JÁ!")).toBeVisible({ timeout: PRAZO_DO_VERDE_MS });
}

/** ENCERRAR JOGO na mesa, confirmar na janela e esperar o FIM DE JOGO!. */
export async function encerrarPelaMesa(page: Page): Promise<void> {
  await tecla(page, "ENCERRAR JOGO").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "ENCERRAR", exact: true })
    .click();
  await expect(titulo(page)).toHaveText("FIM DE JOGO!");
}
