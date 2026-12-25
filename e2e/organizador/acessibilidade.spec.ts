/**
 * Acessibilidade das quatro telas do organizador nos dois esquemas (CEN-58, 59): login, MEUS JOGOS,
 * a mesa e o telão.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { criarJogoE2e } from "../jogador/mesa.ts";
import {
  abrirMesaNaPagina,
  abrirTelao,
  entrarComoOrganizador,
  entrarPelaMesa,
  linkDoTelaoE2e,
  tecla,
  test,
} from "./apoio-mesa.ts";
import { instalarFalsoAuth } from "./falsoAuth.ts";
import { criarRobo } from "./robo.ts";

/** O corpo em cada esquema (D-36): bege no claro, chumbo no escuro. */
const FUNDO = { light: "rgb(191, 170, 136)", dark: "rgb(44, 46, 50)" } as const;

/** Erros do axe (WCAG 2 A e AA) na página inteira, nos dois esquemas. */
async function errosDoAxe(page: Page, tela: string): Promise<string[]> {
  const erros: string[] = [];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("body")).toHaveCSS("background-color", FUNDO[colorScheme]);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    erros.push(
      ...violations.map(
        (v) => `${tela} ${colorScheme}: ${v.id} em ${v.nodes.map((n) => n.target).join(", ")}`,
      ),
    );
  }
  return erros;
}

test("CEN-58, 59 · login, lista, mesa e telão sem erro do axe em claro e em escuro", async ({
  page,
}) => {
  test.slow();
  const erros: string[] = [];
  await instalarFalsoAuth(page.context());
  await page.goto("/mesa");
  await expect(page.getByRole("button", { name: "ENTRAR", exact: true })).toBeVisible();
  erros.push(...(await errosDoAxe(page, "login")));

  const codigo = await criarJogoE2e();
  await entrarComoOrganizador(page);
  await expect(page.getByRole("button", { name: /^ABRIR / }).first()).toBeVisible();
  erros.push(...(await errosDoAxe(page, "lista")));

  // a mesa com alguém na lista, escalado, e um pedido à espera
  await abrirMesaNaPagina(page, codigo);
  await entrarPelaMesa(page, codigo, "Ana");
  await tecla(page, "ESCALAR Ana").click();
  await (await criarRobo(codigo, "Pedro")).pedir();
  await expect(tecla(page, "ACEITAR Pedro")).toBeVisible();
  erros.push(...(await errosDoAxe(page, "mesa")));

  const telao = await abrirTelao(page.context(), await linkDoTelaoE2e(codigo));
  await expect(telao.getByRole("list", { name: "JOGADORES", exact: true })).toBeVisible();
  erros.push(...(await errosDoAxe(telao, "telão")));

  expect(erros).toEqual([]);
});
