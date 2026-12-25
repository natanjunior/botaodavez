/** Os seletores e gestos de tela que os specs do jogador e da mesa dividem. */
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * O verde sai do relógio do próprio celular (1,5 s de amarelo) e dura 10 s; com vários WebKit
 * abertos o quadro atrasa, e os 5 s padrão do `expect` não bastam.
 */
const PRAZO_DO_VERDE_MS = 8000;

/** A região viva do display repete o título: vale o que está à vista. */
export const titulo = (page: Page): Locator => page.locator(".mensagem-titulo");

export const apoio = (page: Page): Locator => page.locator(".mensagem-apoio");

/** Uma tecla da página pelo nome inteiro. */
export const tecla = (page: Page, nome: string): Locator =>
  page.getByRole("button", { name: nome, exact: true });

export const escalados = (page: Page): Locator =>
  page.getByRole("list", { name: "ESCALADOS", exact: true });

export const meuTempo = (page: Page): Locator => page.getByRole("img", { name: /^MEU TEMPO: / });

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
