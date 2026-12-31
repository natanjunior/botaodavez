/**
 * A jornada 3 da festa (spec E6 §6.2): os desfechos da rodada com as telas de verdade. A mesa e o
 * telão são abas do mesmo navegador; a Ana e o Pedro têm cada um o seu celular. O empate exato
 * no ms não sai de toque humano: ali o Pedro é um robô (a única exceção à regra sem robô), que
 * responde com o tempo da Ana lido no observador (o celular dela o mostra na minha linha da ordem,
 * quando a rodada fecha). O observador é um socket de organizador que só ouve.
 */
import { expect, type Page } from "@playwright/test";
import { lerSonda, noBotao } from "../comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  entrarComoOrganizador,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { criarJogoE2e, jogadorRobo } from "../comum/mesa.ts";
import { type Observador, observar } from "../comum/observador.ts";
import {
  apoio,
  confrontoDoCard,
  escalados,
  minhaLinha,
  painelDoCard,
  tecla,
  tempoDoPainel,
  titulo,
} from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

/**
 * Ninguém toca: o verde dura 10 s no relógio de cada celular, e o não apertou de cada um sai
 * dali; com o amarelo e a folga do CI.
 */
const PRAZO_SEM_TOQUE_MS = 20_000;

/** A linha de uma lista da tela, achada pelo nome inteiro da pessoa. */
const linha = (page: Page, lista: string, nome: string) =>
  page
    .getByRole("list", { name: lista, exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

/** A mesa num jogo novo, com o telão aberto pelo link secreto numa aba do mesmo navegador. */
async function mesaETelao(
  browser: Parameters<typeof pessoa>[0],
): Promise<{ mesa: Page; telao: Page; codigo: string }> {
  const mesa = await pessoa(browser, "mesa");
  await entrarComoOrganizador(mesa);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(mesa, codigo);
  const link = await linkDoTelaoE2e(codigo);
  // a sonda do contexto já vale para a aba nova
  const telao = await mesa.context().newPage();
  await telao.goto(link);
  await expect(telao.getByRole("img", { name: /^QR code para entrar em / })).toBeVisible();
  await mesa.bringToFront();
  return { mesa, telao, codigo };
}

/** Um celular entra, a mesa aceita pela tela e ele vê ONLINE. */
async function celularNaSala(
  browser: Parameters<typeof pessoa>[0],
  mesa: Page,
  codigo: string,
  nome: string,
): Promise<Page> {
  const page = await pessoa(browser, "celular");
  await celularEntra(page, codigo, nome);
  await mesaAceita(mesa, nome);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  return page;
}

/**
 * ESCALAR a Ana e o Pedro e esperar a JOGAR destravar. Os `noBotao` da rodada vêm depois disto e
 * antes do `jogar`: no WebKit, escalar dois custa mais que o prazo de um `noBotao`.
 */
async function escalarOsDois(mesa: Page): Promise<void> {
  for (const nome of ["Ana", "Pedro"]) await tecla(mesa, `ESCALAR ${nome}`).click();
  await expect(tecla(mesa, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");
}

/** JOGAR pela tecla e a rodada começa. */
async function jogar(mesa: Page): Promise<void> {
  await tecla(mesa, "JOGAR").click();
  await expect(tecla(mesa, "PARAR")).toBeVisible();
}

/** O `participacaoId` de quem tem esse nome, pelo observador. */
function idDe(observador: Observador, nome: string): string {
  const id = observador.retrato().jogadores.find((j) => j.nome === nome)?.participacaoId;
  if (id === undefined) throw new Error(`O observador não vê ${nome}`);
  return id;
}

/** `312` → `"0,312"`, como o display mostra. */
const emSegundos = (ms: number) => (ms / 1000).toFixed(3).replace(".", ",");

/**
 * O resultado no celular e nas telas grandes: a mesa e o telão no título do display; o celular na
 * título do painel no card da rodada (spec R1 §7.4).
 */
const resultadoNa = (page: Page, celular: boolean) => (celular ? painelDoCard(page) : titulo(page));

test("CEN-29 · CEN-45 · CEN-36 · queimou, ninguém venceu e parar pelo Esc em todas as telas", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const { mesa, telao, codigo } = await mesaETelao(browser);
  const observador = await observar(codigo);
  try {
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    const pedro = await celularNaSala(browser, mesa, codigo, "Pedro");
    const idAna = idDe(observador, "Ana");
    const idPedro = idDe(observador, "Pedro");
    const celulares = [ana, pedro];
    const telas = [mesa, telao, ana, pedro];

    // 1. queimou (CEN-29): o Pedro encosta no amarelo, no mesmo quadro em que ele aparece
    await escalarOsDois(mesa);
    const queimar = noBotao(pedro, "ESPERA", { tocar: true });
    await jogar(mesa);
    await queimar;
    await expect(tecla(pedro, "QUEIMOU!")).toBeVisible();
    // até o resultado, o confronto embaixo do botão (os RIVAIS saíram, spec R1 §7.4). A Ana só
    // toca depois (o verde dela dura 10 s): o resultado tiraria o confronto da tela
    await expect(confrontoDoCard(pedro)).toHaveText("Ana × Pedro vão disputar");
    await noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    await expect.poll(async () => (await lerSonda(pedro)).sons).toContain("queimou");
    const queimou = await observador.esperar((r) => r.rodada?.respostas[idPedro] !== undefined);
    expect(queimou.rodada?.respostas[idPedro]?.tipo).toBe("queimou");
    await observador.esperar((r) => r.rodada?.resultado?.tipo === "vencedor");
    expect(observador.retrato().rodada?.resultado?.vencedores).toEqual([idAna]);
    for (const page of [mesa, telao]) await expect(titulo(page)).toHaveText("ANA VENCEU!");
    // quem ganhou não vê a linha ANA VENCEU! (N14); quem queimou vê o painel dela, com o tempo
    await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
    await expect(painelDoCard(ana)).toHaveCount(0);
    await expect(painelDoCard(pedro)).toHaveText("ANA VENCEU!");
    await expect(tempoDoPainel(pedro)).toHaveText(/^\d,\d{3}$/);
    await expect(linha(mesa, "ORDEM DE CHEGADA", "Pedro")).toContainText("QUEIMOU");

    // 2. ninguém toca até o fim do verde: NINGUÉM VENCEU nas quatro telas (CEN-45)
    const amarelos = celulares.map((page) => noBotao(page, "ESPERA"));
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await Promise.all(amarelos);
    const ninguem = await observador.esperar(
      (r) => r.rodada?.numero === 2 && r.rodada.resultado?.tipo === "ninguem",
      PRAZO_SEM_TOQUE_MS,
    );
    expect(ninguem.rodada?.respostas[idAna]?.tipo).toBe("naoApertou");
    expect(ninguem.rodada?.respostas[idPedro]?.tipo).toBe("naoApertou");
    for (const page of telas) {
      await expect(resultadoNa(page, celulares.includes(page))).toHaveText("NINGUÉM VENCEU");
    }
    for (const page of celulares) await expect(tecla(page, "NÃO APERTOU")).toBeVisible();

    // 3. PARAR pelo Esc na mesa: RODADA PARADA no telão e nos celulares (CEN-36)
    const amarelos3 = celulares.map((page) => noBotao(page, "ESPERA"));
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await Promise.all(amarelos3);
    await mesa.keyboard.press("Escape");
    await observador.esperar((r) => r.rodada?.numero === 3 && r.rodada.estado === "parada");
    expect(observador.retrato().rodada?.resultado?.vencedores).toEqual([]);
    for (const page of telas) {
      await expect(resultadoNa(page, celulares.includes(page))).toHaveText("RODADA PARADA");
    }
    await expect(apoio(mesa)).toHaveText("Sem vencedor");
    await expect(tecla(mesa, "PARAR")).toHaveCount(0);
    for (const page of celulares) await expect(tecla(page, "JÁ!")).toHaveCount(0);
  } finally {
    observador.fechar();
  }
});

test("CEN-46 · CEN-47 · CEN-48 · empate com um celular de verdade e um robô (a única exceção à regra sem robô), desempatar e os dois ganham", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const { mesa, telao, codigo } = await mesaETelao(browser);
  const observador = await observar(codigo);
  // o robô não entra no `fecharRobos` da fixture: fecha à mão
  const robo = await jogadorRobo(codigo, "Pedro");
  try {
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    // o robô pede para entrar e a mesa do navegador o aceita pela tela
    robo.pedir();
    await mesaAceita(mesa, "Pedro");
    const idAna = idDe(observador, "Ana");
    const idPedro = idDe(observador, "Pedro");

    /**
     * A Ana toca no verde, o teste lê o tempo dela no observador logo depois do toque (o tempo do
     * outro não aparece em tela nenhuma durante a rodada, D-26) e o robô responde com esse tempo mais `atraso`, antes de a rodada fechar.
     * Chame `tocar` antes de começar a rodada.
     */
    const tocar = () => noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    async function responder(toque: ReturnType<typeof tocar>, atraso: number): Promise<number> {
      await toque;
      const comAna = await observador.esperar(
        (r) => r.rodada?.estado === "emAndamento" && r.rodada.respostas[idAna]?.tipo === "tempo",
      );
      const rodada = comAna.rodada;
      const daAna = rodada?.respostas[idAna];
      if (rodada == null || daAna?.tipo !== "tempo") {
        throw new Error("A rodada fechou antes de o robô responder");
      }
      const ms = daAna.ms;
      robo.responder(rodada.id, { tipo: "tempo", ms: Math.min(ms + atraso, 10_000) });
      await observador.esperar((r) => r.rodada?.id === rodada.id && r.rodada.estado === "fechada");
      // o display mostrou o mesmo tempo que o servidor guardou, na minha linha da ordem
      await expect(minhaLinha(ana)).toContainText(emSegundos(ms));
      return ms;
    }

    // 1. o empate exato (CEN-46): a mesa, o telão e o celular mostram EMPATE!
    await escalarOsDois(mesa);
    const primeiroToque = tocar();
    await jogar(mesa);
    await responder(primeiroToque, 0);
    const empate = observador.retrato().rodada?.resultado;
    expect(empate?.tipo).toBe("empate");
    expect(empate?.empate).toBe("pendente");
    for (const page of [mesa, telao]) await expect(titulo(page)).toHaveText("EMPATE!");
    await expect(painelDoCard(ana)).toHaveText("EMPATE!");
    await expect(apoio(mesa)).toHaveText("Ana e Pedro");
    await expect(tecla(mesa, "DESEMPATAR")).toBeVisible();
    await expect(tecla(mesa, "OS DOIS GANHAM")).toBeVisible();

    // 2. DESEMPATAR leva a uma rodada só dos dois (CEN-47); o robô responde mais devagar
    const desempateToque = tocar();
    await tecla(mesa, "DESEMPATAR").click();
    await expect(mesa.getByRole("heading", { level: 2, name: "DESEMPATE" })).toBeVisible();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await expect(escalados(mesa).getByRole("listitem")).toHaveCount(2);
    const desempate = await observador.esperar((r) => (r.rodada?.desempateDe ?? null) !== null);
    expect([...(desempate.rodada?.escalados ?? [])].sort()).toEqual([idAna, idPedro].sort());
    await responder(desempateToque, 100);
    expect(observador.retrato().rodada?.resultado?.vencedores).toEqual([idAna]);
    for (const page of [mesa, telao]) await expect(titulo(page)).toHaveText("ANA VENCEU!");
    // quem ganhou não vê a linha ANA VENCEU! (N14)
    await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
    await expect(painelDoCard(ana)).toHaveCount(0);

    // 3. numa segunda rodada empatada, DIVIDIR: OS DOIS GANHAM! (CEN-48)
    const outroToque = tocar();
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await responder(outroToque, 0);
    for (const page of [mesa, telao]) await expect(titulo(page)).toHaveText("EMPATE!");
    await expect(painelDoCard(ana)).toHaveText("EMPATE!");
    await tecla(mesa, "OS DOIS GANHAM").click();
    await observador.esperar((r) => r.rodada?.resultado?.empate === "dividido");
    expect([...(observador.retrato().rodada?.resultado?.vencedores ?? [])].sort()).toEqual(
      [idAna, idPedro].sort(),
    );
    // a Ana é uma das empatadas: VOCÊ GANHOU!, sem a linha dos vencedores (N14)
    await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
    await expect(painelDoCard(ana)).toHaveCount(0);
    for (const page of [mesa, telao]) {
      await expect(titulo(page)).toHaveText("ANA E PEDRO VENCERAM!");
    }
    await expect(tecla(mesa, "DESEMPATAR")).toHaveCount(0);
    await expect(tecla(mesa, "OS DOIS GANHAM")).toHaveCount(0);
  } finally {
    robo.fechar();
    observador.fechar();
  }
});
