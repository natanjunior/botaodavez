import { expect, type Page } from "@playwright/test";

import { VITRINE_E2E } from "./comum/constantes.ts";

export const VITRINE = VITRINE_E2E;

/**
 * Vitrine inteira na tela: fontes prontas e, se houver avatar, já desenhado.
 * Sem movimento: com a suíte inteira rodando, uma página cheia de animações atrasa cada quadro do
 * WebKit, e os testes passam do limite. Quem testa movimento o liga depois de abrir.
 */
export async function abrir(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(VITRINE);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".avatar-neutro")).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}
