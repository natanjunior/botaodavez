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
  tocarDepoisDoVencedor,
} from "../comum/apoio-jogo.ts";
import { PRAZO_RECONEXAO_MS } from "../comum/constantes.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "../comum/mesa.ts";
import { controlarRede, type ModoRede, type Rede } from "../comum/rede.ts";
import {
  esperarVerde,
  linhaDoCard,
  minhaLinha,
  reconectando,
  tecla,
  titulo,
} from "../comum/seletores.ts";

// dois celulares com o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s (o
// `test.slow(condição)` no topo do arquivo não pega: vai num `beforeEach`)
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "dois WebKit e o relógio da rodada");
});

/** A volta da rede espera a próxima tentativa do cliente (até 8 s de espera crescente). */
const PRAZO_DA_VOLTA_MS = 15_000;

/** Um jogador aceito na sala com a rede sob controle (o `controlarRede` vem antes do `goto`). */
async function jogadorComRede(
  browser: Browser,
  mesa: Mesa,
  codigo: string,
  nome: string,
  modo?: ModoRede,
  opcoes?: { cairNoToque?: boolean },
): Promise<{ page: Page; rede: Rede }> {
  const page = await paginaDoAparelho(browser);
  await prepararSonda(page);
  const rede = await controlarRede(page, modo, opcoes);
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
  // como um celular que perde o Wi-Fi: o socket cai e o `online` chega à página na volta
  const { page: ana, rede } = await jogadorComRede(browser, mesa, codigo, "Ana", "ambos");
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
  await expect(tecla(ana, "APERTOU")).toBeVisible();
  // Pedro aperta no verde dele (antes de os 10 s acabarem enquanto a Ana não volta)
  await esperarVerde(pedro);
  await tocarBotao(pedro);
  await mesa.esperar((r) => r.rodada?.respondeu.length === 1);
  expect(mesa.retrato().rodada?.respostas[id]).toBeUndefined();

  // a luz RECONECTANDO do card do jogo: a prova de que o `toBeHidden` abaixo não é à toa
  await expect(reconectando(ana)).toBeVisible();
  await rede.voltar();

  // a meta de 10 (D-93): reconecta em menos de 5 s, com a folga do CI
  await expect(reconectando(ana)).toBeHidden({ timeout: PRAZO_RECONEXAO_MS });
  await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
  const retrato = await mesa.esperar(
    (r) => r.rodada?.respostas[id]?.tipo === "tempo",
    PRAZO_DA_VOLTA_MS,
  );
  const resposta = retrato.rodada?.respostas[id];
  expect(resposta?.tipo === "tempo" && resposta.ms < 10_000).toBe(true);
  expect(retrato.rodada?.estado).toBe("fechada");
  mesa.fechar();
});

test("CEN-37 · apertou e a rede caiu no mesmo quadro: o valor reenviado é o medido", async ({
  browser,
}) => {
  test.slow();
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  // a rede cai no toque: o primeiro envio do tempo não sai do celular
  const { page: ana, rede } = await jogadorComRede(browser, mesa, codigo, "Ana", "ambos", {
    cairNoToque: true,
  });
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
  await mesa.jogar();
  const id = mesa.idDe("Ana");
  await anaToca;
  const medido = await rede.medido;
  await expect(tecla(ana, "APERTOU")).toBeVisible();
  await presencaDe(mesa, "Ana", "offline");
  expect(mesa.retrato().rodada?.respostas[id]).toBeUndefined();
  await tocarDepoisDoVencedor(pedro, medido);

  await rede.voltar();
  const retrato = await mesa.esperar(
    (r) => r.rodada?.respostas[id]?.tipo === "tempo",
    PRAZO_DA_VOLTA_MS,
  );
  expect(retrato.rodada?.respostas[id]).toEqual({ tipo: "tempo", ms: medido });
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
  // quem ganhou não vê a linha ANA VENCEU! (N14)
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  await expect(linhaDoCard(ana)).toHaveCount(0);

  await rede.voltar();

  await expect(tecla(pedro, "NÃO APERTOU")).toBeVisible({ timeout: PRAZO_DA_VOLTA_MS });
  await expect(linhaDoCard(pedro)).toHaveText(/^ANA VENCEU! \d,\d{3}$/);
  // o que o celular dele mediu sem rede não muda o fechamento
  expect(mesa.retrato().rodada?.respostas[idPedro]?.tipo).toBe("naoApertou");
  mesa.fechar();
});

test("CEN-41 · recarregar no meio é fora desta rodada e o celular só manda NÃO APERTOU", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  const amarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  const id = mesa.idDe("Ana");
  await amarelo;

  await ana.reload();

  // volta para o jogo, na rodada, mas fora dela (D-65)
  await expect(titulo(ana)).toHaveText("Você ficou fora desta rodada");
  // a rodada já chegou à página recarregada: um amarelo contado dela acabaria até aqui + o amarelo
  const chegouAte = await ana.evaluate(() => performance.now());
  await expect(ana.getByRole("heading", { name: "RODADA 1", exact: true })).toBeVisible();
  await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
  // sem espera fixa (D-93) e sem robô (ele mudaria a escalação, e a resposta dele não diz que o
  // verde daquele celular chegou): o Pedro tem o mesmo amarelo da rodada, então o verde dele
  // marca a hora em que o da Ana chegaria.
  await noBotao(pedro, "JÁ!");
  // A página recarregada recebeu a rodada depois do Pedro: se ela contasse um amarelo próprio
  // (o defeito do D-65), o verde viria depois do dele. O relógio dela tem de passar do amarelo
  // contado da chegada, e mais dois quadros (o verde entra num quadro). Só então a Ana confere
  // que o botão não veio.
  const amareloMs = mesa.retrato().rodada?.duracaoAmareloMs ?? 0;
  await ana.waitForFunction((fim) => performance.now() >= fim, chegouAte + amareloMs);
  await ana.evaluate(
    () => new Promise((pronto) => requestAnimationFrame(() => requestAnimationFrame(pronto))),
  );
  await expect(tecla(ana, "JÁ!")).toHaveCount(0);
  expect((await lerSonda(ana)).respostas).toBe(0);
  // sem outra aba jogando, a página recém-aberta manda NÃO APERTOU (T6): nenhum tempo. A rodada
  // fecha quando o verde do Pedro acaba (ele não toca), e a Ana vê NÃO APERTOU na linha dela
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "naoApertou");
  await mesa.esperar((r) => r.rodada?.estado === "fechada", 15_000);
  await expect(minhaLinha(ana)).toContainText("NÃO APERTOU");
  expect((await lerSonda(ana)).respostas).toBe(0);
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
  // o resultado sai nos celulares sem a mesa: quem ganhou vê VOCÊ GANHOU! (sem a linha, N14), o
  // outro a linha do vencedor
  for (const page of [ana, pedro]) {
    await expect(
      tecla(page, "VOCÊ GANHOU!").or(linhaDoCard(page).filter({ hasText: /VENCEU! \d,\d{3}$/ })),
    ).toBeVisible();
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

  await expect(tecla(ana, "NÃO APERTOU")).toBeVisible();
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "naoApertou", PRAZO_DA_VOLTA_MS);
  expect((await lerSonda(ana)).respostas).toBe(1);
  mesa.fechar();
});
