/**
 * A jornada 1 da festa (spec E6 §6.2): a noite de Natal inteira com as telas de verdade. A mesa e o
 * telão são abas do mesmo navegador (o computador do Natan); a Vó Maria, a Ana, o Pedro e o
 * Fulano têm cada um o seu celular. O observador é um socket de organizador que só ouve.
 */
import { expect, type Page } from "@playwright/test";
import { ALFABETO_CODIGO } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { lerSonda, noBotao, tocarDepoisDoVencedor } from "../comum/apoio-jogo.ts";
import { entrarComoOrganizador, linhaDoJogador, test } from "../comum/apoio-mesa.ts";
import { ORIGEM_E2E } from "../comum/constantes.ts";
import type { RetratoJogo } from "../comum/mesa.ts";
import { type Observador, observar } from "../comum/observador.ts";
import { lerQr } from "../comum/qr.ts";
import {
  encerrarPelaMesa,
  minhaLinha,
  painelDoCard,
  tecla,
  tempoDoPainel,
  titulo,
} from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

const URL_DA_MESA = new RegExp(`/mesa/([${ALFABETO_CODIGO}]{5})$`);
/** Um tempo escrito na tela, como `0,287`. */
const TEMPO = /\d,\d{3}/;
const AGUARDANDO = "Aguardando o organizador aceitar…";
const RECUSADO = "O organizador não aceitou sua entrada";

const nomeDoCodigo = (codigo: string) => `Código do jogo: ${[...codigo].join(" ")}`;

/** O "Jogo de <dia>" de agora, no fuso do `nomePadraoJogo`. */
const nomePadraoDeHoje = () =>
  `Jogo de ${new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(Date.now())}`;

/** `312` → `"0,312"`, como o display mostra. */
const emSegundos = (ms: number) => (ms / 1000).toFixed(3).replace(".", ",");

/** A linha de uma lista da tela, achada pelo nome inteiro da pessoa. */
const linha = (page: Page, lista: string, nome: string) =>
  page
    .getByRole("list", { name: lista, exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

const itens = (page: Page, lista: string) =>
  page.getByRole("list", { name: lista, exact: true }).getByRole("listitem");

/** O nome do jogo no topo de cada tela. */
const nomeDoJogo = (page: Page, nome: string) => page.getByText(nome, { exact: true }).first();

/** A tela de entrar já aberta: escreve o nome, aperta ENTRAR e espera o aguardando. */
async function pedirEntrada(page: Page, nome: string): Promise<void> {
  await page.getByRole("textbox", { name: "NOME" }).fill(nome);
  await tecla(page, "ENTRAR").click();
  await expect(page.getByText(AGUARDANDO, { exact: true })).toBeVisible();
}

/** O código digitado na `/` (CEN-06): ENTRAR leva à tela de entrar do jogo. */
async function entrarPeloCodigo(page: Page, codigo: string, nome: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Código do jogo" }).fill(codigo);
  await tecla(page, "ENTRAR").click();
  await expect(page).toHaveURL(new RegExp(`/${codigo}$`));
  await pedirEntrada(page, nome);
}

/** RENOMEAR pelo bloco JOGO da mesa (CEN-03). */
async function renomear(mesa: Page, nome: string): Promise<void> {
  await tecla(mesa, "RENOMEAR").click();
  await mesa.getByRole("textbox", { name: "NOME DO JOGO" }).fill(nome);
  await tecla(mesa, "SALVAR").click();
  await expect(mesa.getByRole("heading", { level: 1, name: nome, exact: true })).toBeVisible();
}

/** O `ms` da resposta de tempo de alguém no retrato; `NaN` se não for tempo. */
function msDe(retrato: RetratoJogo, id: string): number {
  const resposta = retrato.rodada?.respostas[id];
  return resposta?.tipo === "tempo" ? resposta.ms : Number.NaN;
}

/** Espera o observador ver o tempo de cada um na rodada em andamento e devolve o retrato. */
function comTempos(observador: Observador, ids: readonly string[]): Promise<RetratoJogo> {
  return observador.esperar((r) => ids.every((id) => r.rodada?.respostas[id]?.tipo === "tempo"));
}

/**
 * O vencedor em cada tela: o título na mesa e no telão; no celular de quem perdeu, a linha
 * do painel com o tempo do vencedor; no de quem ganhou, VOCÊ GANHOU! sem ele (N14).
 */
async function verVencedor(
  { telas, ganhou, perderam }: { telas: Page[]; ganhou: Page; perderam: Page[] },
  nome: string,
  ms: number,
): Promise<void> {
  for (const page of telas) await expect(titulo(page)).toHaveText(`${nome} VENCEU!`);
  for (const page of perderam) {
    await expect(painelDoCard(page)).toHaveText(`${nome} VENCEU!`);
    await expect(tempoDoPainel(page)).toHaveText(emSegundos(ms));
  }
  await expect(tecla(ganhou, "VOCÊ GANHOU!")).toBeVisible();
  await expect(painelDoCard(ganhou)).toHaveCount(0);
}

test("CEN-01 · CEN-02 · CEN-03 · CEN-06 · CEN-07 · CEN-61 · CEN-62 · CEN-21 · CEN-25 · CEN-27 · CEN-28 · CEN-30 · CEN-43 · CEN-44 · CEN-49 · CEN-51 · CEN-52 · CEN-53 · CEN-54 · Noite de Natal com a mesa, o telão e três celulares", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);

  // 1. a mesa: entra (CEN-01), NOVO JOGO com o nome do dia (CEN-02) e renomeia (CEN-03)
  const mesa = await pessoa(browser, "mesa");
  await entrarComoOrganizador(mesa);
  const antes = nomePadraoDeHoje();
  await tecla(mesa, "NOVO JOGO").click();
  await expect(mesa).toHaveURL(URL_DA_MESA);
  const codigo = URL_DA_MESA.exec(mesa.url())?.[1];
  if (codigo === undefined) throw new Error(`Sem código na URL ${mesa.url()}`);
  const nomeDoDia = mesa.getByRole("heading", { level: 1 });
  await expect(nomeDoDia).toHaveText(/^Jogo de \d{2}\/\d{2}$/);
  // o dia de antes e o de depois: o teste pode cruzar a meia-noite
  expect([antes, nomePadraoDeHoje()]).toContain(await nomeDoDia.textContent());
  await renomear(mesa, "Natal 2026");

  // 2. o telão: ABRIR TELÃO abre outra aba do mesmo navegador, com a sonda do contexto
  const novaAba = mesa.context().waitForEvent("page");
  await tecla(mesa, "ABRIR TELÃO").click();
  const telao = await novaAba;
  await telao.waitForLoadState();
  // o endereço sem http (DT-13)
  const endereco = `${ORIGEM_E2E.replace(/^https?:\/\//, "")}/${codigo}`;
  const qr = telao.getByRole("img", { name: `QR code para entrar em ${endereco}` });
  await expect(qr).toBeVisible();
  await expect(telao.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
  await expect(
    telao.getByRole("heading", { level: 1, name: "Natal 2026", exact: true }),
  ).toBeVisible();
  // sem LIGAR SOM o rufar não toca (D-72). Só o Chromium prova o áudio liberado (como o CEN-53
  // do desktop): o WebKit do Playwright no Windows nem tem `AudioContext`, e lá a tecla continua
  // LIGAR SOM. A sonda registra os sons nos dois motores
  const liberaAudio = testInfo.project.name === "festa-android";
  await tecla(telao, "LIGAR SOM").click();
  if (liberaAudio) await expect(tecla(telao, "DESLIGAR SOM")).toBeVisible();
  await mesa.bringToFront();

  // 3. a Vó Maria pelo QR do telão (CEN-07), a Ana e o Pedro pelo código digitado (CEN-06), e
  // o Fulano, que a mesa recusa (CEN-62)
  const link = await lerQr(qr);
  expect(link).toBe(`${ORIGEM_E2E}/${codigo}`);

  // o observador só depois do QR: o `lerQr` prende o processo do teste por segundos (o retrato
  // de pixels atravessa o protocolo número a número), e um socket aberto sem responder ao
  // batimento (2,5 s) é derrubado pelo servidor
  const observador = await observar(codigo);
  try {
    const vo = await pessoa(browser, "celular");
    await vo.goto(link);
    // no celular, o código mora no título do card (spec R1 §7.4, DJ-09)
    await expect(
      vo.getByRole("heading", { name: `ENTRAR NO JOGO · ${codigo}`, exact: true }),
    ).toBeVisible();
    await pedirEntrada(vo, "Vó Maria");
    const ana = await pessoa(browser, "celular");
    await entrarPeloCodigo(ana, codigo, "Ana");
    const pedro = await pessoa(browser, "celular");
    await entrarPeloCodigo(pedro, codigo, "Pedro");
    const fulano = await pessoa(browser, "celular");
    await celularEntra(fulano, codigo, "Fulano");

    await tecla(mesa, "RECUSAR Fulano").click();
    await expect(fulano.locator(".aviso-texto", { hasText: RECUSADO })).toBeVisible();
    await expect(tecla(mesa, "ACEITAR Fulano")).toHaveCount(0);
    await expect(linhaDoJogador(mesa, "Fulano")).toHaveCount(0);
    // o Fulano sai da festa: um contexto a menos pesando no resto da noite
    await fulano.context().close();

    // 4. a mesa aceita os três (CEN-61) e escala os três (CEN-21)
    const celulares = [
      { nome: "Vó Maria", page: vo },
      { nome: "Ana", page: ana },
      { nome: "Pedro", page: pedro },
    ];
    for (const { nome, page } of celulares) {
      await mesaAceita(mesa, nome);
      await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
    }
    for (const { nome } of celulares) await tecla(mesa, `ESCALAR ${nome}`).click();
    for (const { page } of celulares) {
      await expect(titulo(page)).toHaveText("VOCÊ FOI ESCALADO!");
      await expect.poll(async () => (await lerSonda(page)).sons).toContain("escalado");
    }
    const idVo = observador.retrato().jogadores.find((j) => j.nome === "Vó Maria")?.participacaoId;
    const idAna = observador.retrato().jogadores.find((j) => j.nome === "Ana")?.participacaoId;
    const idPedro = observador.retrato().jogadores.find((j) => j.nome === "Pedro")?.participacaoId;
    if (idVo === undefined || idAna === undefined || idPedro === undefined) {
      throw new Error("O observador não vê os três jogadores");
    }

    // 5. JOGAR: amarelo direto em todos (CEN-25); a Ana toca no verde (CEN-27)
    const amarelos = celulares.map(({ page }) => noBotao(page, "ESPERA"));
    const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    const jogar = tecla(mesa, "JOGAR");
    await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
    await jogar.click();
    await Promise.all(amarelos);
    for (const { page } of celulares) await expect(page.getByText(/^[321]$/)).toHaveCount(0);
    await anaToca;
    const soAna = await comTempos(observador, [idAna]);
    // o toque da Ana responde na hora, com o Pedro e a Vó ainda sem tocar (CEN-28); o tempo dela
    // sai na minha linha da ordem, no resultado
    await expect(tecla(ana, "APERTOU")).toBeVisible();

    // o telão vê "já apertou", sem tempo (CEN-30, CEN-52); os outros celulares, o confronto,
    // também sem tempo (o "já respondeu" é de quem assiste, DJ-15)
    await expect(
      linha(telao, "JOGADORES", "Ana").getByText("Já apertou", { exact: true }),
    ).toBeVisible();
    await expect(telao.locator("main")).not.toContainText(TEMPO);
    // o Pedro e a Vó Maria tocam depois de ver a Ana, cada um quando o relógio da própria página
    // passou do tempo dela (ganha o menor tempo medido em cada celular, não quem toca antes). Os
    // dois ao mesmo tempo: o verde dura 10 s, e no WebKit com as outras jornadas da festa rodando
    // juntas, um depois do outro passava disso
    const msAna = msDe(soAna, idAna);
    await Promise.all(
      (
        [
          [pedro, idPedro],
          [vo, idVo],
        ] as const
      ).map(async ([outro, id]) => {
        await expect(outro.locator(".card-rodada")).toContainText("Ana");
        await expect(outro.locator(".card-rodada")).not.toContainText(TEMPO);
        await tocarDepoisDoVencedor(outro, msAna);
        await observador.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
      }),
    );

    const primeira = await comTempos(observador, [idAna, idPedro, idVo]);
    expect(msDe(soAna, idAna)).toBe(msDe(primeira, idAna));
    expect(msDe(primeira, idAna)).toBeLessThan(msDe(primeira, idPedro));
    expect(msDe(primeira, idAna)).toBeLessThan(msDe(primeira, idVo));

    // 6. a revelação: rufar e vitória no telão (CEN-43, CEN-53), a Ana ganha
    await observador.esperar((r) => r.rodada?.resultado?.tipo === "vencedor");
    expect(observador.retrato().rodada?.resultado?.vencedores).toEqual([idAna]);
    await expect.poll(async () => (await lerSonda(telao)).sons).toEqual(["rufar", "vitoria"]);
    if (liberaAudio) expect((await lerSonda(telao)).audio).toEqual(["liberado", "liberado"]);
    await verVencedor(
      { telas: [mesa, telao], ganhou: ana, perderam: [pedro, vo] },
      "ANA",
      msDe(primeira, idAna),
    );
    // cada celular vê o próprio tempo na minha linha (CEN-28), o mesmo que o servidor guardou
    for (const [page, id] of [
      [ana, idAna],
      [pedro, idPedro],
      [vo, idVo],
    ] as const) {
      await expect(minhaLinha(page)).toContainText(emSegundos(msDe(primeira, id)));
    }
    // o Pedro vê só o tempo dele e o da vencedora (D-26)
    await expect(linha(pedro, "ORDEM DE CHEGADA", "Ana").locator(".lista-valor")).toContainText(
      emSegundos(msDe(primeira, idAna)),
    );
    await expect(linha(pedro, "ORDEM DE CHEGADA", "Pedro").locator(".lista-valor")).toContainText(
      emSegundos(msDe(primeira, idPedro)),
    );
    await expect(linha(pedro, "ORDEM DE CHEGADA", "Vó Maria")).toBeVisible();
    await expect(linha(pedro, "ORDEM DE CHEGADA", "Vó Maria").locator(".lista-valor")).toHaveCount(
      0,
    );
    // a mesa vê os três tempos
    await expect(itens(mesa, "ORDEM DE CHEGADA")).toHaveCount(3);
    for (const [nome, id] of [
      ["Ana", idAna],
      ["Pedro", idPedro],
      ["Vó Maria", idVo],
    ] as const) {
      await expect(linha(mesa, "ORDEM DE CHEGADA", nome)).toContainText(
        emSegundos(msDe(primeira, id)),
      );
    }

    // 7. o resultado fica (CEN-44): o renomear é um retrato sabido depois do fim da rodada
    await renomear(mesa, "Natal 2026!");
    await observador.esperar((r) => r.nomeJogo === "Natal 2026!");
    for (const page of [telao, ana, pedro, vo]) {
      await expect(nomeDoJogo(page, "Natal 2026!")).toBeVisible();
    }
    await verVencedor(
      { telas: [mesa, telao], ganhou: ana, perderam: [pedro, vo] },
      "ANA",
      msDe(primeira, idAna),
    );

    // 8. JOGAR OUTRA VEZ (CEN-49): o Pedro toca no verde, a Ana e a Vó Maria depois
    const amarelos2 = celulares.map(({ page }) => noBotao(page, "ESPERA"));
    const pedroToca = noBotao(pedro, "JÁ!", { tocar: true, prazoMs: 15_000 });
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await Promise.all(amarelos2);
    for (const { page } of celulares) {
      await expect(page.locator(".card-rodada-titulo", { hasText: "RODADA 2" })).toBeVisible();
      await expect(page.getByRole("list", { name: "ORDEM DE CHEGADA" })).toHaveCount(0);
    }
    await pedroToca;
    const soPedro = await comTempos(observador, [idPedro]);
    // a Ana e a Vó Maria, cada uma pelo próprio relógio, como na primeira rodada
    const msPedro = msDe(soPedro, idPedro);
    await Promise.all([ana, vo].map((outro) => tocarDepoisDoVencedor(outro, msPedro)));
    const segunda = await comTempos(observador, [idPedro, idAna, idVo]);
    expect(segunda.rodada?.id).not.toBe(primeira.rodada?.id);
    await observador.esperar((r) => r.rodada?.resultado?.tipo === "vencedor");
    expect(observador.retrato().rodada?.resultado?.vencedores).toEqual([idPedro]);
    await verVencedor(
      { telas: [mesa, telao], ganhou: pedro, perderam: [ana, vo] },
      "PEDRO",
      msDe(segunda, idPedro),
    );
    await expect
      .poll(async () => (await lerSonda(telao)).sons)
      .toEqual(["rufar", "vitoria", "rufar", "vitoria"]);

    // 9. ENCERRAR: FIM DE JOGO! em todas as telas (CEN-54), com as posições do placar
    await encerrarPelaMesa(mesa);
    // Ana e Pedro com 1 vitória: o desempate é o melhor tempo (D-91); a Vó Maria, sem vitória, é 3ª
    const melhor = (id: string) => Math.min(msDe(primeira, id), msDe(segunda, id));
    const [primeiroNome, segundoNome] =
      melhor(idAna) <= melhor(idPedro) ? ["Ana", "Pedro"] : ["Pedro", "Ana"];
    const posicaoDoSegundo = melhor(idAna) === melhor(idPedro) ? "1º" : "2º";
    // no telão, o título neutro do FIM (DT-08)
    await expect(telao.getByText("FIM DE JOGO · MAIS VITÓRIAS", { exact: true })).toBeVisible();
    for (const page of [mesa, telao, ana, pedro, vo]) {
      // na mesa o placar do FIM tem o rótulo VITÓRIAS · MELHOR TEMPO (R1 §7.5)
      const placar = page === mesa ? "VITÓRIAS · MELHOR TEMPO" : "PLACAR";
      if (page !== telao) await expect(titulo(page)).toHaveText("FIM DE JOGO!");
      await expect(itens(page, placar)).toHaveCount(3);
      await expect(linha(page, placar, primeiroNome)).toContainText("1º");
      await expect(linha(page, placar, segundoNome)).toContainText(posicaoDoSegundo);
      await expect(linha(page, placar, "Vó Maria")).toContainText("3º");
      await expect(linha(page, placar, "Vó Maria")).toContainText("0 vitórias");
    }
  } finally {
    observador.fechar();
  }
});
