/** Falhas no meio da rodada: rede que cai, página recarregada, mesa que fecha e página oculta. */
import { type Browser, expect, type Page } from "@playwright/test";
import {
  entrarNoJogo,
  jogadorNaSala,
  lerSonda,
  mostrar,
  noBotao,
  ocultar,
  paginaDoAparelho,
  prepararSonda,
  test,
  tocarBotao,
} from "./apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "./mesa.ts";
import { controlarRede, type Rede } from "./rede.ts";

// dois celulares com o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s (o
// `test.slow(condição)` no topo do arquivo não pega: vai num `beforeEach`)
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "dois WebKit e o relógio da rodada");
});

/** A volta da rede espera a próxima tentativa do cliente (até 8 s de espera crescente). */
const PRAZO_DA_VOLTA_MS = 15_000;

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

/** Um jogador aceito na sala com a rede sob controle (o `controlarRede` vem antes do `goto`). */
async function jogadorComRede(
  browser: Browser,
  mesa: Mesa,
  codigo: string,
  nome: string,
): Promise<{ page: Page; rede: Rede }> {
  const page = await paginaDoAparelho(browser);
  await prepararSonda(page);
  const rede = await controlarRede(page);
  await entrarNoJogo(page, codigo, nome);
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
  await mesa.aceitar(nome);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  return { page, rede };
}

const presencaDe = (mesa: Mesa, nome: string, presenca: "online" | "offline") =>
  mesa.esperar((r) => r.jogadores.some((j) => j.nome === nome && j.presenca === presenca));

test("CEN-37 · caiu no amarelo, apertou no verde e, ao voltar, a mesa recebe o tempo", async ({
  browser,
}) => {
  test.slow();
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const { page: ana, rede } = await jogadorComRede(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  const amarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  const id = mesa.idDe("Ana");

  await amarelo;
  await rede.cair();
  await presencaDe(mesa, "Ana", "offline");
  // sem rede, o verde chega pelo relógio do próprio celular
  await esperarVerde(ana);
  await tocarBotao(ana);
  await expect(botao(ana, "APERTOU")).toBeVisible();
  // Pedro aperta no verde dele (antes de os 10 s acabarem enquanto a Ana não volta)
  await esperarVerde(pedro);
  await tocarBotao(pedro);
  await mesa.esperar((r) => r.rodada?.respondeu.length === 1);
  expect(mesa.retrato().rodada?.respostas[id]).toBeUndefined();

  await rede.voltar();

  const retrato = await mesa.esperar(
    (r) => r.rodada?.respostas[id]?.tipo === "tempo",
    PRAZO_DA_VOLTA_MS,
  );
  const resposta = retrato.rodada?.respostas[id];
  expect(resposta?.tipo === "tempo" && resposta.ms < 10_000).toBe(true);
  expect(retrato.rodada?.estado).toBe("fechada");
  mesa.fechar();
});

test("CEN-39 · CEN-40 · offline no meio e a mesa fecha sem ele: ele vê NÃO APERTOU", async ({
  browser,
}) => {
  test.slow();
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const { page: pedro, rede } = await jogadorComRede(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  const amarelo = noBotao(pedro, "ESPERA");
  await mesa.jogar();
  const idPedro = mesa.idDe("Pedro");

  await amarelo;
  await rede.cair();
  await presencaDe(mesa, "Pedro", "offline");
  await esperarVerde(ana);
  await tocarBotao(ana);
  // a rodada espera quem caiu (CEN-38)
  await mesa.esperar((r) => r.rodada?.respondeu.length === 1);
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");

  await mesa.fecharSem("Pedro");
  const fechado = mesa.retrato();
  expect(fechado.rodada?.respostas[idPedro]?.tipo).toBe("naoApertou");
  expect(fechado.rodada?.resultado?.vencedores).toEqual([mesa.idDe("Ana")]);
  await expect(titulo(ana)).toHaveText("ANA VENCEU!");
  await expect(botao(ana, "VOCÊ GANHOU!")).toBeVisible();

  await rede.voltar();

  await expect(botao(pedro, "NÃO APERTOU")).toBeVisible({ timeout: PRAZO_DA_VOLTA_MS });
  await expect(titulo(pedro)).toHaveText("ANA VENCEU!");
  // o que o celular dele mediu sem rede não muda o fechamento
  expect(mesa.retrato().rodada?.respostas[idPedro]?.tipo).toBe("naoApertou");
  mesa.fechar();
});

test("CEN-41 · recarregar no meio é fora desta rodada e o celular não manda nada", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  const amarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  const id = mesa.idDe("Ana");
  await amarelo;

  await ana.reload();

  // volta para o jogo, na rodada, mas fora dela (D-65)
  await expect(titulo(ana)).toHaveText("Você ficou fora desta rodada");
  await expect(ana.getByRole("heading", { name: "RODADA 1", exact: true })).toBeVisible();
  await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
  // passa o amarelo e o verde chegaria: o botão não responde e nada sai
  await ana.waitForTimeout(2000);
  await expect(botao(ana, "JÁ!")).toHaveCount(0);
  expect((await lerSonda(ana)).respostas).toBe(0);
  expect(mesa.retrato().rodada?.respostas[id]).toBeUndefined();
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");

  await mesa.parar();
  await expect(titulo(ana)).toHaveText("RODADA PARADA");
  mesa.fechar();
});

test("CEN-42 · a mesa fecha o socket no meio e os celulares terminam a rodada", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await mesa.jogar();

  mesa.fechar();

  for (const page of [ana, pedro]) {
    await esperarVerde(page);
    await tocarBotao(page);
  }
  // o resultado sai nos celulares sem a mesa
  for (const page of [ana, pedro]) {
    await expect(titulo(page)).toHaveText(/VENCEU!$/);
  }

  // ao reabrir, a mesa vê o estado atual
  const reaberta = await abrirMesa(codigo);
  const rodada = reaberta.retrato().rodada;
  expect(rodada?.estado).toBe("fechada");
  expect(rodada?.resultado?.tipo).toBe("vencedor");
  expect(Object.keys(rodada?.respostas ?? {})).toHaveLength(2);
  reaberta.fechar();
});

test("D-58 · ocultar no verde é não apertou ao voltar", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await mesa.jogar();
  const id = mesa.idDe("Ana");

  await esperarVerde(ana);
  await ocultar(ana);
  await presencaDe(mesa, "Ana", "offline");
  expect(mesa.retrato().rodada?.respostas[id]).toBeUndefined();

  await mostrar(ana);

  await expect(botao(ana, "NÃO APERTOU")).toBeVisible();
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "naoApertou", PRAZO_DA_VOLTA_MS);
  expect((await lerSonda(ana)).respostas).toBe(1);
  mesa.fechar();
});
