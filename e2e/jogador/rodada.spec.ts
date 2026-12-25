/** A rodada vista do celular: escalado, amarelo, verde, tempo, queimou, suspense e parada. */
import { type Browser, expect, type Page } from "@playwright/test";
import { jogadorNaSala, lerSonda, noBotao, test, tocarBotao } from "./apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "./mesa.ts";

// dois celulares com o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s (o
// `test.slow(condição)` no topo do arquivo não pega: vai num `beforeEach`)
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "dois WebKit e o relógio da rodada");
});

/** O tempo do display: `"0,312"`. */
const TEMPO = /^\d,\d{3}$/;

const botao = (page: Page, texto: string) => page.getByRole("button", { name: texto, exact: true });
/**
 * O verde sai do relógio do próprio celular (1,5 s de amarelo) e dura 10 s; com vários WebKit
 * abertos o quadro atrasa, e os 5 s padrão do `expect` não bastam.
 */
const PRAZO_DO_VERDE_MS = 8000;
const esperarVerde = (page: Page) =>
  expect(botao(page, "JÁ!")).toBeVisible({ timeout: PRAZO_DO_VERDE_MS });
/** A região viva do display repete o título: vale o que está à vista. */
const titulo = (page: Page) => page.locator(".mensagem-titulo");
const meuTempo = (page: Page) => page.getByRole("img", { name: /^MEU TEMPO: / });
const rival = (page: Page, nome: string) =>
  page.getByRole("list", { name: "RIVAIS" }).getByRole("listitem").filter({ hasText: nome });

/** O valor do display MEU TEMPO, lido do nome acessível (`"MEU TEMPO: 0,312"`). */
async function lerTempo(page: Page): Promise<string> {
  const nome = (await meuTempo(page).getAttribute("aria-label")) ?? "";
  return nome.replace(/^MEU TEMPO: /, "");
}

/** Ana e Pedro na sala, em celulares próprios, e escalados pela mesa. */
async function anaEPedroEscalados(
  browser: Browser,
): Promise<{ mesa: Mesa; ana: Page; pedro: Page }> {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  return { mesa, ana, pedro };
}

test("CEN-21 · escalado vê VOCÊ FOI ESCALADO! e ouve escalado", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  await jogadorNaSala(browser, mesa, codigo, "Pedro");
  expect((await lerSonda(ana)).sons).not.toContain("escalado");

  await mesa.escalar(["Ana", "Pedro"]);

  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  await expect.poll(async () => (await lerSonda(ana)).sons).toContain("escalado");
  mesa.fechar();
});

test("CEN-25 · CEN-27 · CEN-28 · ESPERA, JÁ! e o tempo no display", async ({ browser }) => {
  const { mesa, ana } = await anaEPedroEscalados(browser);

  const amarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();

  // amarelo na hora, sem contagem (CEN-25)
  await amarelo;
  await expect(ana.getByText(/^[321]$/)).toHaveCount(0);
  const sonsNoAmarelo = (await lerSonda(ana)).sons.length;
  // verde sem som (CEN-27)
  await esperarVerde(ana);
  expect((await lerSonda(ana)).sons).toHaveLength(sonsNoAmarelo);

  await tocarBotao(ana);

  // o tempo medido no celular, na hora (CEN-28)
  await expect(botao(ana, "APERTOU")).toBeVisible();
  await expect(meuTempo(ana)).toHaveAttribute("aria-label", /^MEU TEMPO: \d,\d{3}$/);
  const tempo = await lerTempo(ana);
  expect(tempo).toMatch(TEMPO);
  expect(Number(tempo.replace(",", "."))).toBeLessThan(10);
  const id = mesa.idDe("Ana");
  const retrato = await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
  const resposta = retrato.rodada?.respostas[id];
  expect(resposta?.tipo === "tempo" ? (resposta.ms / 1000).toFixed(3).replace(".", ",") : "").toBe(
    tempo,
  );
  mesa.fechar();
});

test("CEN-29 · tocar no amarelo queima e mostra os rivais", async ({ browser }) => {
  const { mesa, pedro } = await anaEPedroEscalados(browser);

  // o dedo encosta no mesmo quadro em que o amarelo aparece
  const queimar = noBotao(pedro, "ESPERA", { tocar: true });
  await mesa.jogar();
  await queimar;

  await expect(botao(pedro, "QUEIMOU!")).toBeVisible();
  await expect.poll(async () => (await lerSonda(pedro)).sons).toContain("queimou");
  // não vira verde depois do amarelo: a resposta já foi
  await pedro.waitForTimeout(1800);
  await expect(botao(pedro, "JÁ!")).toHaveCount(0);
  await expect(pedro.getByRole("list", { name: "RIVAIS" }).getByRole("listitem")).toHaveCount(2);
  await expect(rival(pedro, "Ana")).toBeVisible();
  const id = mesa.idDe("Pedro");
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "queimou");
  mesa.fechar();
});

test("CEN-30 · o rival vê Já apertou de quem apertou, sem tempo", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);

  await mesa.jogar();
  await esperarVerde(ana);
  await expect(rival(pedro, "Ana")).toContainText("Aguardando");
  await tocarBotao(ana);

  await expect(rival(pedro, "Ana")).toContainText("Já apertou");
  await expect(rival(pedro, "Ana")).not.toContainText(/\d,\d{3}/);
  await expect(rival(pedro, "Ana").locator(".lista-valor")).toHaveCount(0);
  // Pedro ainda joga: a rodada continua
  await esperarVerde(pedro);
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");
  mesa.fechar();
});

test("CEN-34 · pointerdown sozinho conta o toque", async ({ browser }) => {
  const { mesa, ana } = await anaEPedroEscalados(browser);

  await mesa.jogar();
  await esperarVerde(ana);
  // só o encostar, sem soltar: nada de pointerup nem click
  await botao(ana, "JÁ!").dispatchEvent("pointerdown", {
    button: 0,
    pointerType: "touch",
    isPrimary: true,
  });

  await expect(botao(ana, "APERTOU")).toBeVisible();
  const id = mesa.idDe("Ana");
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
  expect((await lerSonda(ana)).respostas).toBe(1);
  mesa.fechar();
});

test("CEN-36 · rodada parada mostra RODADA PARADA", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);

  const amarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  await amarelo;
  await mesa.parar();

  for (const page of [ana, pedro]) {
    await expect(titulo(page)).toHaveText("RODADA PARADA");
    await expect(botao(page, "JÁ!")).toHaveCount(0);
  }
  expect(mesa.retrato().rodada?.resultado?.vencedores).toEqual([]);
  mesa.fechar();
});

test("CEN-58 · ESPERA, JÁ! e APERTOU são textos distintos", async ({ browser }) => {
  const { mesa, ana } = await anaEPedroEscalados(browser);

  const vendoAmarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  const amarelo = await vendoAmarelo;
  const verde = await noBotao(ana, "JÁ!");
  await tocarBotao(ana);
  const apertou = await noBotao(ana, "APERTOU");

  expect([amarelo.texto, verde.texto, apertou.texto]).toEqual(["ESPERA", "JÁ!", "APERTOU"]);
  // e por forma: o desenho de cada estado é outro, e o anel vai de tracejado a cheio
  expect(new Set([amarelo.simbolo, verde.simbolo, apertou.simbolo]).size).toBe(3);
  expect([amarelo.anel, verde.anel, apertou.anel]).toEqual(["tracejado", "cheio", null]);
  mesa.fechar();
});
