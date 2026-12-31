/** A rodada vista do celular: escalado, amarelo, verde, tempo, queimou, suspense e parada. */
import { type Browser, expect, type Page } from "@playwright/test";
import { jogadorNaSala, lerSonda, noBotao, test, tocarBotao } from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "../comum/mesa.ts";
import {
  confrontoDoCard,
  esperarVerde,
  minhaLinha,
  painelDoCard,
  tecla,
  titulo,
} from "../comum/seletores.ts";

// dois celulares com o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s (o
// `test.slow(condição)` no topo do arquivo não pega: vai num `beforeEach`)
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "dois WebKit e o relógio da rodada");
});

/** O tempo do display: `"0,312"`. */
const TEMPO = /^\d,\d{3}$/;

/**
 * A linha de quem joga no display de quem assiste (o rótulo é o confronto, "Ana × Pedro"): o sinal
 * "já respondeu" de cada um (CEN-30, spec R1 §7.4, DJ-15).
 */
const naRodada = (page: Page, nome: string) =>
  page
    .locator(".card-rodada")
    .getByRole("list", { name: / × / })
    .getByRole("listitem")
    .filter({ hasText: nome });

/** O meu tempo, lido da minha linha da ORDEM DE CHEGADA (`"0,312"`). */
async function lerTempo(page: Page): Promise<string> {
  await expect(minhaLinha(page)).toContainText(/\d,\d{3}/);
  return (await minhaLinha(page).locator(".lista-valor .sr-only").textContent()) ?? "";
}

/** Ana e Pedro na sala, em celulares próprios, e escalados pela mesa. */
async function anaEPedroEscalados(
  browser: Browser,
): Promise<{ codigo: string; mesa: Mesa; ana: Page; pedro: Page }> {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  return { codigo, mesa, ana, pedro };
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
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);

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

  // o toque responde na hora; o tempo medido no celular sai na minha linha da ordem, quando a
  // rodada fecha (CEN-28)
  await expect(tecla(ana, "APERTOU")).toBeVisible();
  const id = mesa.idDe("Ana");
  const retrato = await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
  const resposta = retrato.rodada?.respostas[id];
  await esperarVerde(pedro);
  await tocarBotao(pedro);
  const tempo = await lerTempo(ana);
  expect(tempo).toMatch(TEMPO);
  expect(Number(tempo.replace(",", "."))).toBeLessThan(10);
  expect(resposta?.tipo === "tempo" ? (resposta.ms / 1000).toFixed(3).replace(".", ",") : "").toBe(
    tempo,
  );
  mesa.fechar();
});

test("CEN-29 · tocar no amarelo queima e mostra o confronto", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);

  // o dedo encosta no mesmo quadro em que o amarelo aparece
  const queimar = noBotao(pedro, "ESPERA", { tocar: true });
  await mesa.jogar();
  await queimar;

  await expect(tecla(pedro, "QUEIMOU!")).toBeVisible();
  await expect.poll(async () => (await lerSonda(pedro)).sons).toContain("queimou");
  const id = mesa.idDe("Pedro");
  const queimou = (await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "queimou")).rodada
    ?.respostas[id];
  // não vira verde depois do amarelo: a resposta já foi. Sem espera fixa (D-93) e sem robô (o
  // confronto abaixo seria outro): a Ana tem o mesmo amarelo da rodada, então o verde dela marca
  // a hora em que o do Pedro chegaria
  await noBotao(ana, "JÁ!");
  await expect(tecla(pedro, "JÁ!")).toHaveCount(0);
  expect(mesa.retrato().rodada?.respostas[id]).toEqual(queimou);
  // até o resultado, o confronto embaixo do botão (os RIVAIS saíram, spec R1 §7.4)
  await expect(confrontoDoCard(pedro)).toHaveText("Ana × Pedro vão disputar");
  mesa.fechar();
});

test("CEN-30 · quem assiste vê Já apertou de quem apertou, sem tempo", async ({ browser }) => {
  const { codigo, mesa, ana, pedro } = await anaEPedroEscalados(browser);
  // o "já respondeu" mora no display de quem assiste (spec R1 §7.4, DJ-15)
  const bia = await jogadorNaSala(browser, mesa, codigo, "Bia");

  await mesa.jogar();
  await esperarVerde(ana);
  await expect(naRodada(bia, "Ana")).toContainText("Aguardando");
  await tocarBotao(ana);

  await expect(naRodada(bia, "Ana")).toContainText("Já apertou");
  await expect(naRodada(bia, "Ana")).not.toContainText(/\d,\d{3}/);
  await expect(naRodada(bia, "Ana").locator(".lista-valor")).toHaveCount(0);
  await expect(naRodada(bia, "Pedro")).toContainText("Aguardando");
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
  await tecla(ana, "JÁ!").dispatchEvent("pointerdown", {
    button: 0,
    pointerType: "touch",
    isPrimary: true,
  });

  await expect(tecla(ana, "APERTOU")).toBeVisible();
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
    await expect(painelDoCard(page)).toHaveText("RODADA PARADA");
    await expect(tecla(page, "JÁ!")).toHaveCount(0);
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
