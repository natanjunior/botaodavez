/**
 * Acessibilidade das quatro telas do organizador nos dois esquemas (CEN-58, 59): login, MEUS JOGOS,
 * a mesa e o telão.
 */
import { expect } from "@playwright/test";
import {
  abrirMesaNaPagina,
  abrirTelao,
  entrarComoOrganizador,
  entrarPelaMesa,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { errosDoAxe } from "../comum/axe.ts";
import { instalarFalsoAuth } from "../comum/falsoAuth.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";
import { tecla } from "../comum/seletores.ts";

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
