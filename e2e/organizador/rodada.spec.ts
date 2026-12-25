/**
 * A RODADA na mesa de verdade (CEN-20, 22, 24, 36, 38, 40, 42, 43, 44, 49): os robôs respondem
 * pelo WebSocket como os celulares responderiam, e a mesa joga, para e fecha pelas teclas da tela
 * e pelos atalhos (D-75).
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { criarJogoE2e } from "../jogador/mesa.ts";
import {
  abrirMesaNaPagina,
  abrirTelao,
  entrarComoOrganizador,
  entrarPelaMesa,
  jogarCom,
  linkDoTelaoE2e,
  mesaNova,
  tecla,
  test,
} from "./apoio-mesa.ts";

/** A região viva do display repete o título: vale o que está à vista. */
const titulo = (page: Page) => page.locator(".mensagem-titulo");

const escalados = (page: Page) => page.getByRole("list", { name: "ESCALADOS", exact: true });

/** As linhas da ORDEM DE CHEGADA, na ordem da tela. */
const ordem = (page: Page): Locator =>
  page.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true }).getByRole("listitem");

test("CEN-20, 24 · JOGAR travada com 1 escalado e ausente durante a rodada", async ({ page }) => {
  const codigo = await mesaNova(page);
  await entrarPelaMesa(page, codigo, "Ana");
  await entrarPelaMesa(page, codigo, "Bia");

  await tecla(page, "ESCALAR Ana").click();
  const jogar = tecla(page, "JOGAR");
  await expect(jogar).toHaveAttribute("aria-disabled", "true");
  await expect(jogar).toHaveAccessibleDescription("Escale pelo menos 2 jogadores");
  // travada, o clique não começa nada (o Playwright não clica em aria-disabled sem o force)
  await jogar.click({ force: true });
  await expect(tecla(page, "PARAR")).toHaveCount(0);

  await tecla(page, "ESCALAR Bia").click();
  await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
  await jogar.click();

  await expect(tecla(page, "PARAR")).toBeVisible();
  // uma rodada por vez: nem JOGAR nem JOGAR OUTRA VEZ enquanto ela anda
  await expect(tecla(page, "JOGAR")).toHaveCount(0);
  await expect(tecla(page, "JOGAR OUTRA VEZ")).toHaveCount(0);
});

test("CEN-22 · com um escalado offline, JOGAR SEM <NOME> joga sem ele", async ({ page }) => {
  const codigo = await mesaNova(page);
  await entrarPelaMesa(page, codigo, "Ana");
  await entrarPelaMesa(page, codigo, "Bia");
  const caio = await entrarPelaMesa(page, codigo, "Caio");
  for (const nome of ["Ana", "Bia", "Caio"]) await tecla(page, `ESCALAR ${nome}`).click();
  await expect(tecla(page, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");

  await caio.cair();

  const jogar = tecla(page, "JOGAR");
  await expect(jogar).toHaveAttribute("aria-disabled", "true");
  await expect(jogar).toHaveAccessibleDescription("Caio está offline");
  await tecla(page, "JOGAR SEM CAIO").click();

  await expect(tecla(page, "PARAR")).toBeVisible();
  await expect(escalados(page).getByRole("listitem")).toHaveCount(2);
  await expect(escalados(page).getByTitle("Caio", { exact: true })).toHaveCount(0);
  await expect(escalados(page).getByTitle("Ana", { exact: true })).toBeVisible();
  await expect(escalados(page).getByTitle("Bia", { exact: true })).toBeVisible();
});

test("CEN-36 · PARAR pela tecla e pelo Esc mostram RODADA PARADA", async ({ page }) => {
  await entrarComoOrganizador(page);
  for (const modo of ["tecla", "esc"] as const) {
    const codigo = await criarJogoE2e();
    await abrirMesaNaPagina(page, codigo);
    await entrarPelaMesa(page, codigo, "Ana");
    await entrarPelaMesa(page, codigo, "Bia");
    await jogarCom(page, ["Ana", "Bia"]);

    if (modo === "tecla") await tecla(page, "PARAR").click();
    else await page.keyboard.press("Escape");

    await expect(titulo(page)).toHaveText("RODADA PARADA");
    await expect(page.locator(".mensagem-apoio")).toHaveText("Sem vencedor");
    await expect(tecla(page, "PARAR")).toHaveCount(0);
    await expect(tecla(page, "JOGAR OUTRA VEZ")).toBeVisible();
  }
});

test("CEN-38, 40 · robô cai no meio, Aguardando <nome> (offline), FECHAR SEM <NOME>, resultado com ele NÃO APERTOU", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const pedro = await entrarPelaMesa(page, codigo, "Pedro");
  await jogarCom(page, ["Ana", "Pedro"]);

  await ana.responder({ tipo: "tempo", ms: 300 });
  await pedro.cair();

  // pela peça: o `Aviso` repete o texto na região viva logo depois, e o `getByText` acharia os dois
  await expect(
    page.locator(".aviso-texto", { hasText: "Aguardando Pedro (offline)" }),
  ).toBeVisible();
  // a rodada espera: o resultado ainda não saiu
  await expect(titulo(page)).toHaveCount(0);
  await expect(tecla(page, "PARAR")).toBeVisible();
  await tecla(page, "FECHAR SEM PEDRO").click();

  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(ordem(page)).toHaveCount(2);
  await expect(ordem(page).nth(0)).toContainText("Ana");
  await expect(ordem(page).nth(1)).toContainText("Pedro");
  await expect(ordem(page).nth(1)).toContainText("NÃO APERTOU");
  await expect(tecla(page, "FECHAR SEM PEDRO")).toHaveCount(0);
});

test("CEN-42 · fechar e reabrir a aba no meio da rodada mostra a rodada em andamento; depois, o resultado", async ({
  page,
  context,
}) => {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const bia = await entrarPelaMesa(page, codigo, "Bia");
  await jogarCom(page, ["Ana", "Bia"]);

  await page.close();
  // a rodada continua sem a mesa: a Ana responde com a aba fechada
  await ana.responder({ tipo: "tempo", ms: 300 });

  const aba = await context.newPage();
  await abrirMesaNaPagina(aba, codigo);
  await expect(tecla(aba, "PARAR")).toBeVisible();
  await expect(escalados(aba).getByRole("listitem")).toHaveCount(2);
  await expect(titulo(aba)).toHaveCount(0);

  await bia.responder({ tipo: "tempo", ms: 450 });

  await expect(titulo(aba)).toHaveText("ANA VENCEU!");
  await expect(tecla(aba, "PARAR")).toHaveCount(0);
});

test("CEN-43 · resultado com os tempos de todos na ordem", async ({ page }) => {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const bia = await entrarPelaMesa(page, codigo, "Bia");
  await jogarCom(page, ["Ana", "Bia"]);

  // quem responde primeiro não é quem chega primeiro: vale o tempo
  await ana.responder({ tipo: "tempo", ms: 450 });
  await bia.responder({ tipo: "tempo", ms: 300 });

  await expect(titulo(page)).toHaveText("BIA VENCEU!");
  await expect(ordem(page)).toHaveCount(2);
  await expect(ordem(page).nth(0)).toContainText("Bia");
  await expect(ordem(page).nth(0)).toContainText("0,300");
  await expect(ordem(page).nth(1)).toContainText("Ana");
  await expect(ordem(page).nth(1)).toContainText("0,450");
});

test("CEN-44 · o resultado fica na mesa e no telão até a mesa escalar alguém", async ({
  page,
  context,
}) => {
  const codigo = await mesaNova(page);
  const telao = await abrirTelao(context, await linkDoTelaoE2e(codigo));
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const bia = await entrarPelaMesa(page, codigo, "Bia");
  await entrarPelaMesa(page, codigo, "Caio");
  await jogarCom(page, ["Ana", "Bia"]);
  await ana.responder({ tipo: "tempo", ms: 300 });
  await bia.responder({ tipo: "tempo", ms: 450 });

  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");
  // depois da pausa da revelação, o resultado continua nas duas telas
  await telao.waitForTimeout(1000);
  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");
  await expect(tecla(page, "JOGAR OUTRA VEZ")).toBeVisible();

  await tecla(page, "ESCALAR Caio").click();

  await expect(titulo(page)).toHaveCount(0);
  await expect(tecla(page, "JOGAR")).toBeVisible();
  await expect(tecla(page, "JOGAR OUTRA VEZ")).toHaveCount(0);
  await expect(titulo(telao)).toHaveCount(0);
  await expect(telao.getByText(`Entre em http://localhost:4173/${codigo}`)).toBeVisible();
});

test("CEN-49 · JOGAR OUTRA VEZ pela tecla e pelo espaço, e TROCAR JOGADORES limpa a escalação", async ({
  page,
}) => {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const bia = await entrarPelaMesa(page, codigo, "Bia");
  await entrarPelaMesa(page, codigo, "Caio");
  await jogarCom(page, ["Ana", "Bia"]);

  /** Os dois respondem e a mesa mostra o resultado com JOGAR OUTRA VEZ. */
  const fecharRodada = async () => {
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 450 });
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    await expect(tecla(page, "JOGAR OUTRA VEZ")).toBeVisible();
  };
  /** A rodada nova é a de número `n`, com os mesmos dois escalados. */
  const rodadaComOsMesmos = async (n: number) => {
    await expect(tecla(page, "PARAR")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: `RODADA ${n}` })).toBeVisible();
    await expect(escalados(page).getByRole("listitem")).toHaveCount(2);
    await expect(escalados(page).getByTitle("Ana", { exact: true })).toBeVisible();
    await expect(escalados(page).getByTitle("Bia", { exact: true })).toBeVisible();
  };

  await fecharRodada();
  await tecla(page, "JOGAR OUTRA VEZ").click();
  await rodadaComOsMesmos(2);

  await fecharRodada();
  await page.keyboard.press("Space");
  await rodadaComOsMesmos(3);

  await fecharRodada();
  await tecla(page, "TROCAR JOGADORES").click();

  await expect(page.getByText("Escale quem vai disputar", { exact: true })).toBeVisible();
  await expect(tecla(page, "JOGAR")).toHaveAttribute("aria-disabled", "true");
  for (const nome of ["Ana", "Bia"]) await expect(tecla(page, `ESCALAR ${nome}`)).toBeVisible();
});

test("clicou ESCALAR com o mouse e apertou espaço: a rodada começa", async ({ page }) => {
  const codigo = await mesaNova(page);
  await entrarPelaMesa(page, codigo, "Ana");
  await entrarPelaMesa(page, codigo, "Bia");
  await tecla(page, "ESCALAR Ana").click();
  await tecla(page, "ESCALAR Bia").click();
  await expect(tecla(page, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");

  // o clique soltou o foco da tecla: o espaço é o atalho, não um segundo clique no REMOVER
  await page.keyboard.press("Space");

  await expect(tecla(page, "PARAR")).toBeVisible();
  await expect(escalados(page).getByRole("listitem")).toHaveCount(2);
});
