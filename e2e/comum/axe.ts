/** As análises do axe (WCAG 2 A e AA) que os specs de acessibilidade dividem. */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const TAGS_DO_AXE = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** O corpo do aparelho em cada esquema (D-36): bege no claro, chumbo no escuro. */
const FUNDO = { light: "rgb(191, 170, 136)", dark: "rgb(44, 46, 50)" } as const;

export type Esquema = keyof typeof FUNDO;

/** Troca o esquema do sistema e espera o corpo do aparelho mudar de cor. */
export async function esquema(page: Page, colorScheme: Esquema): Promise<void> {
  await page.emulateMedia({ colorScheme });
  await expect(page.locator("body")).toHaveCSS("background-color", FUNDO[colorScheme]);
}

/** Erros do axe na página inteira, no esquema em vigor. */
export async function analisar(page: Page, momento: string): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS_DO_AXE).analyze();
  return violations.map((v) => `${momento}: ${v.id} em ${v.nodes.map((n) => n.target).join(", ")}`);
}

/**
 * Erros do axe na página inteira, nos dois esquemas. Com `contrasteForcado`, analisa cada esquema
 * também em alto contraste, onde o navegador souber emular (só o Chromium). A página fica no
 * esquema escuro.
 */
export async function errosDoAxe(
  page: Page,
  tela: string,
  { contrasteForcado = false }: { contrasteForcado?: boolean } = {},
): Promise<string[]> {
  const forcar = contrasteForcado && page.context().browser()?.browserType().name() === "chromium";
  const erros: string[] = [];
  for (const colorScheme of ["light", "dark"] as const) {
    await esquema(page, colorScheme);
    erros.push(...(await analisar(page, `${tela} ${colorScheme}`)));
    if (forcar) {
      // em alto contraste as cores são as do sistema: o fundo não se confere
      await page.emulateMedia({ forcedColors: "active" });
      erros.push(...(await analisar(page, `${tela} ${colorScheme} alto contraste`)));
      await page.emulateMedia({ forcedColors: null });
    }
  }
  return erros;
}
