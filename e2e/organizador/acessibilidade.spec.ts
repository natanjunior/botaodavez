/**
 * Acessibilidade das telas do organizador (CEN-58, 59; spec E6 §6.7): login, MEUS JOGOS, a mesa em
 * cada momento da noite, as janelas e o telão, nos dois esquemas e no alto contraste do Windows
 * (`forcedColors`, só no Chromium). Violação de qualquer impacto entra na lista (D-88).
 */
import { expect, type Page } from "@playwright/test";
import { novoSegredo } from "../../packages/server/src/aleatorio.ts";
import { prepararSonda } from "../comum/apoio-jogo.ts";
import {
  entrarComoOrganizador,
  entrarPelaMesa,
  jogarCom,
  linkDoTelaoE2e,
  mesaNova,
  test,
} from "../comum/apoio-mesa.ts";
import { errosDoAxe } from "../comum/axe.ts";
import { instalarFalsoAuth } from "../comum/falsoAuth.ts";
import { abrirMesa, criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";
import { encerrarPelaMesa, tecla, titulo } from "../comum/seletores.ts";

const axe = (page: Page, tela: string) => errosDoAxe(page, tela, { contrasteForcado: true });
/** O telão é chumbo nos dois esquemas do sistema (DT-17). */
const axeTelao = (page: Page, tela: string) =>
  errosDoAxe(page, tela, { contrasteForcado: true, corpo: "dark" });

/** O texto à vista de um aviso; a região viva ao lado o repete. */
const aviso = (page: Page, texto: string) => page.locator(".aviso-texto", { hasText: texto });
/** A linha do jogo na lista MEUS JOGOS da sidebar. */
const linhaDoJogo = (page: Page, codigo: string) =>
  page
    .getByRole("list", { name: "MEUS JOGOS", exact: true })
    .getByRole("listitem")
    .filter({ hasText: codigo });

test("CEN-58, 59 · login (também sem internet) e MEUS JOGOS (também na T11)", async ({ page }) => {
  test.slow();
  const erros: string[] = [];
  await instalarFalsoAuth(page.context());
  await page.goto("/mesa");
  await expect(page.getByRole("button", { name: "ENTRAR", exact: true })).toBeVisible();
  erros.push(...(await axe(page, "login")));

  await page.context().setOffline(true);
  await expect(aviso(page, "Sem internet")).toBeVisible();
  erros.push(...(await axe(page, "login sem internet")));
  await page.context().setOffline(false);

  const codigo = await criarJogoE2e();
  await entrarComoOrganizador(page);
  await expect(linhaDoJogo(page, codigo)).toBeVisible();
  erros.push(...(await axe(page, "MEUS JOGOS")));

  // a primeira leitura da lista não chega ao servidor: a sidebar oferece TENTAR DE NOVO
  await page.route("**/api/jogos", (rota) => rota.abort("internetdisconnected"));
  await page.reload();
  await expect(tecla(page, "TENTAR DE NOVO")).toBeVisible();
  erros.push(...(await axe(page, "MEUS JOGOS sem a lista")));
  await page.unroute("**/api/jogos");

  expect(erros).toEqual([]);
});

test("CEN-58, 59 · mesa vazia, com pedidos, escalação travada, rodada, aguardando, resultado, empate e FIM", async ({
  page,
}) => {
  test.slow();
  const erros: string[] = [];
  const codigo = await mesaNova(page);
  await expect(page.getByText(/^Ninguém entrou ainda/).first()).toBeVisible();
  erros.push(...(await axe(page, "mesa vazia")));

  const ana = await criarRobo(codigo, "Ana");
  await ana.pedir();
  await expect(tecla(page, "ACEITAR Ana")).toBeVisible();
  erros.push(...(await axe(page, "mesa com pedidos")));
  await tecla(page, "ACEITAR Ana").click();
  await ana.esperar((r) => r.tipo === "jogo");

  await tecla(page, "ESCALAR Ana").click();
  await expect(tecla(page, "JOGAR")).toHaveAttribute("aria-disabled", "true");
  erros.push(...(await axe(page, "escalação travada")));

  const pedro = await entrarPelaMesa(page, codigo, "Pedro");
  await jogarCom(page, ["Pedro"]);
  erros.push(...(await axe(page, "rodada")));

  await ana.responder({ tipo: "tempo", ms: 300 });
  await pedro.cair();
  await expect(
    page.locator(".rodada-apoio", { hasText: "Aguardando Pedro (offline)" }),
  ).toBeVisible();
  erros.push(...(await axe(page, "aguardando")));

  await tecla(page, "FECHAR SEM PEDRO").click();
  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  erros.push(...(await axe(page, "resultado")));

  await pedro.voltar();
  await expect(tecla(page, "JOGAR OUTRA VEZ")).not.toHaveAttribute("aria-disabled", "true");
  await tecla(page, "JOGAR OUTRA VEZ").click();
  await ana.responder({ tipo: "tempo", ms: 300 });
  await pedro.responder({ tipo: "tempo", ms: 300 });
  await expect(titulo(page)).toHaveText("EMPATE!");
  await expect(tecla(page, "DESEMPATAR")).toBeVisible();
  erros.push(...(await axe(page, "empate")));

  await tecla(page, "OS DOIS GANHAM").click();
  await encerrarPelaMesa(page);
  erros.push(...(await axe(page, "FIM")));

  expect(erros).toEqual([]);
});

test.describe("1024x768", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test("CEN-58, 59 · mesa com a sidebar recolhida e aberta", async ({ page }) => {
    const erros: string[] = [];
    const codigo = await mesaNova(page);
    const gatilho = tecla(page, "Mostrar ou esconder MEUS JOGOS");
    await expect(gatilho).toBeVisible();
    await expect(linhaDoJogo(page, codigo)).toHaveCount(0);
    erros.push(...(await axe(page, "sidebar recolhida")));

    await gatilho.click();
    await expect(linhaDoJogo(page, codigo)).toBeVisible();
    erros.push(...(await axe(page, "sidebar aberta")));

    expect(erros).toEqual([]);
  });
});

test("CEN-58, 59 · janelas abertas (ENCERRAR, APAGAR, TIRAR)", async ({ page }) => {
  test.slow();
  const erros: string[] = [];
  const codigo = await mesaNova(page);
  await entrarPelaMesa(page, codigo, "Ana");
  const janela = page.getByRole("alertdialog");

  await tecla(page, "TIRAR DO JOGO Ana").click();
  await expect(janela).toBeVisible();
  erros.push(...(await axe(page, "janela TIRAR")));
  await janela.getByRole("button", { name: "CANCELAR", exact: true }).click();
  await expect(janela).toHaveCount(0);

  await tecla(page, "ENCERRAR JOGO").click();
  await expect(janela).toBeVisible();
  erros.push(...(await axe(page, "janela ENCERRAR")));
  await janela.getByRole("button", { name: "CANCELAR", exact: true }).click();
  await expect(janela).toHaveCount(0);

  await linhaDoJogo(page, codigo)
    .getByRole("button", { name: /^Mais opções de / })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  erros.push(...(await axe(page, "menu ⋯ do jogo")));
  await page.getByRole("menuitem", { name: "APAGAR", exact: true }).click();
  await expect(janela).toBeVisible();
  // a tecla de apagar destravada também: o contraste da laranja muda com o estado
  await janela.getByRole("textbox").fill(codigo);
  erros.push(...(await axe(page, "janela APAGAR")));
  await janela.getByRole("button", { name: "CANCELAR", exact: true }).click();
  await expect(janela).toHaveCount(0);

  expect(erros).toEqual([]);
});

test("CEN-58, 59 · telão parado, rodada, revelação, FIM e link inválido", async ({ page }) => {
  test.slow();
  const erros: string[] = [];
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await criarRobo(codigo, "Ana");
  const pedro = await criarRobo(codigo, "Pedro");
  for (const robo of [ana, pedro]) {
    await robo.pedir();
    await mesa.esperar((r) => r.pedidos.some((p) => p.nome === robo.nome));
    await mesa.aceitar(robo.nome);
  }
  const link = await linkDoTelaoE2e(codigo);
  // a revelação longa ("E O VENCEDOR É…") dá tempo para as análises dentro dela
  await prepararSonda(page, { pausaRevelacaoMs: 10_000 });
  await page.goto(link);
  await expect(page.getByRole("list", { name: "JOGADORES", exact: true })).toBeVisible();
  erros.push(...(await axeTelao(page, "telão parado")));

  await mesa.escalar(["Ana", "Pedro"]);
  await mesa.jogar();
  await expect(page.getByText("RODADA 1 · VALENDO!", { exact: true })).toBeVisible();
  await ana.responder({ tipo: "tempo", ms: 312 });
  await expect(page.getByText("Já apertou", { exact: true })).toBeVisible();
  erros.push(...(await axeTelao(page, "telão na rodada")));

  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(page)).toHaveText("E O VENCEDOR É…");
  erros.push(...(await axeTelao(page, "telão na revelação")));
  await expect(titulo(page)).toHaveText("E O VENCEDOR É…");
  await expect(titulo(page)).toHaveText("ANA VENCEU!", { timeout: 15_000 });
  erros.push(...(await axeTelao(page, "telão com o vencedor")));

  await mesa.encerrar();
  await expect(page.getByText("FIM DE JOGO · MAIS VITÓRIAS", { exact: true })).toBeVisible();
  erros.push(...(await axeTelao(page, "telão no FIM")));

  await page.goto(`${link.slice(0, link.indexOf("#"))}#${novoSegredo()}`);
  await page.reload();
  await expect(page.getByText(/^Esse link de telão não vale mais/)).toBeVisible();
  erros.push(...(await axeTelao(page, "telão com link inválido")));

  mesa.fechar();
  expect(erros).toEqual([]);
});
