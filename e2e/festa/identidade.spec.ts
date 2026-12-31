/**
 * A jornada 4 da festa (spec E6 §6.2): quem a pessoa é, com as telas de verdade. A mesa, o telão e
 * o celular do Natan são abas do mesmo navegador (o computador logado dele); a Ana, o Pedro (dois
 * celulares, um depois do outro) e o Zeca (que depois empresta o celular para a Bia) têm cada um o
 * seu celular. O observador é um socket de organizador que só ouve.
 */
import { expect, type Page } from "@playwright/test";
import { noBotao, tocarDepoisDoVencedor } from "../comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  entrarComoOrganizador,
  linhaDoJogador,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { type Observador, observar } from "../comum/observador.ts";
import {
  abrirMenu,
  escalados,
  noMenu,
  painelDoCard,
  tecla,
  tempoDoPainel,
  titulo,
} from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

const AGUARDANDO = "Aguardando o organizador aceitar…";
const OUTRA_PESSOA = "NÃO É VOCÊ? ENTRAR COMO OUTRA PESSOA";

const nomeEmUso = (nome: string) =>
  `Já tem alguém com o nome ${nome} nesse jogo. Escolhe outro nome.`;

const campoNome = (page: Page) => page.getByRole("textbox", { name: "NOME" });
const online = (page: Page) => page.getByText("ONLINE", { exact: true });
/** Exato: a região viva do display repete a frase com o nome junto. */
const aguardando = (page: Page) => page.getByText(AGUARDANDO, { exact: true });
/** O texto à vista do aviso; a região viva ao lado o repete. */
const aviso = (page: Page, texto: string) => page.locator(".aviso-texto", { hasText: texto });
const lerToken = (page: Page) => page.evaluate(() => localStorage.getItem("bdv:token"));

/** A linha de uma lista da tela, achada pelo nome inteiro da pessoa. */
const linha = (page: Page, lista: string, nome: string) =>
  page
    .getByRole("list", { name: lista, exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

/**
 * A lista JOGADORES da sala (no celular e no telão parado) à vista, sem a pessoa. O ÚLTIMO VENCEDOR
 * pode continuar mostrando quem saiu: a rodada ganha fica no histórico (CEN-66).
 */
async function foraDaSala(page: Page, nome: string): Promise<void> {
  await expect(page.getByRole("list", { name: "JOGADORES", exact: true })).toBeVisible();
  await expect(linha(page, "JOGADORES", nome)).toHaveCount(0);
}

/**
 * O vencedor em cada tela: o título na mesa e no telão; no celular de quem perdeu, a linha
 * do painel "FULANO VENCEU!" com o tempo; no de quem ganhou, VOCÊ GANHOU! sem essa linha (N14).
 */
async function verVencedor(
  { telas, ganhou, perderam }: { telas: Page[]; ganhou: Page; perderam: Page[] },
  nome: string,
): Promise<void> {
  for (const page of telas) await expect(titulo(page)).toHaveText(`${nome} VENCEU!`);
  for (const page of perderam) {
    await expect(painelDoCard(page)).toHaveText(`${nome} VENCEU!`);
    await expect(tempoDoPainel(page)).toHaveText(/^\d,\d{3}$/);
  }
  await expect(tecla(ganhou, "VOCÊ GANHOU!")).toBeVisible();
  await expect(painelDoCard(ganhou)).toHaveCount(0);
}

/** O `participacaoId` atual de quem tem esse nome, pelo observador. */
function idDe(observador: Observador, nome: string): string {
  const id = observador.retrato().jogadores.find((j) => j.nome === nome)?.participacaoId;
  if (id === undefined) throw new Error(`O observador não vê ${nome}`);
  return id;
}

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
  await expect(online(page)).toBeVisible();
  return page;
}

/** A lixeira da linha e o TIRAR da janela (D-38); a linha some da mesa. */
async function tirarPelaMesa(mesa: Page, nome: string): Promise<void> {
  await tecla(mesa, `TIRAR DO JOGO ${nome}`).click();
  await mesa
    .getByRole("alertdialog", { name: `Tirar ${nome} do jogo?`, exact: true })
    .getByRole("button", { name: "TIRAR", exact: true })
    .click();
  await expect(linhaDoJogador(mesa, nome)).toHaveCount(0);
}

/**
 * Uma rodada em que `vencedor` toca primeiro no verde e `outro` toca depois de o servidor guardar
 * o tempo do vencedor. Os `noBotao` vêm antes do JOGAR, para não perder o amarelo. A JOGAR é a da
 * sala ou a JOGAR OUTRA VEZ do resultado, a que estiver na tela.
 */
async function rodadaGanhaPor(
  mesa: Page,
  observador: Observador,
  vencedor: { page: Page; id: string },
  outro: { page: Page; id: string },
): Promise<void> {
  const amarelos = [vencedor.page, outro.page].map((page) => noBotao(page, "ESPERA"));
  const toque = noBotao(vencedor.page, "JÁ!", { tocar: true, prazoMs: 15_000 });
  const jogar = mesa.getByRole("button", { name: /^JOGAR( OUTRA VEZ)?$/ });
  await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
  const anterior = observador.retrato().rodada?.id ?? null;
  await jogar.click();
  await expect(tecla(mesa, "PARAR")).toBeVisible();
  const nova = await observador.esperar(
    (r) => r.rodada !== null && r.rodada.id !== anterior && r.rodada.estado === "emAndamento",
  );
  const rodadaId = nova.rodada?.id;
  if (rodadaId === undefined) throw new Error("Sem rodada nova");
  await Promise.all(amarelos);
  await toque;
  const guardada = await observador.esperar(
    (r) => r.rodada?.id === rodadaId && r.rodada.respostas[vencedor.id]?.tipo === "tempo",
  );
  const doVencedor = guardada.rodada?.respostas[vencedor.id];
  if (doVencedor?.tipo !== "tempo") throw new Error("Sem o tempo do vencedor");
  await tocarDepoisDoVencedor(outro.page, doVencedor.ms);
  const fechada = await observador.esperar(
    (r) => r.rodada?.id === rodadaId && r.rodada.resultado?.tipo === "vencedor",
  );
  expect(fechada.rodada?.resultado?.vencedores).toEqual([vencedor.id]);
}

test("CEN-14 · CEN-15 · CEN-16 · CEN-19 · CEN-23 · CEN-63 · CEN-64 · CEN-66 · voltar, trocar de celular, emprestar, tirar e renomear com todas as telas", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const { mesa, telao, codigo } = await mesaETelao(browser);
  const observador = await observar(codigo);
  try {
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    let pedro = await celularNaSala(browser, mesa, codigo, "Pedro");
    const zeca = await celularNaSala(browser, mesa, codigo, "Zeca");
    const idAna = idDe(observador, "Ana");
    const pedroAntigo = idDe(observador, "Pedro");

    // 1. o Pedro fecha a aba e abre o link de novo no mesmo celular: direto na sala como "Pedro",
    // sem pedido novo (CEN-14)
    const celularDoPedro = pedro.context();
    await pedro.close();
    await observador.esperar((r) =>
      r.jogadores.some((j) => j.participacaoId === pedroAntigo && j.presenca === "offline"),
    );
    await expect(linhaDoJogador(mesa, "Pedro").getByText("Offline", { exact: true })).toBeVisible();
    const marcaDaVolta = observador.marca();
    pedro = await celularDoPedro.newPage();
    await pedro.goto(`/${codigo}`);
    await expect(online(pedro)).toBeVisible();
    await expect(tecla(pedro, "Menu de Pedro")).toBeVisible();
    await expect(campoNome(pedro)).toHaveCount(0);
    await observador.esperar((r) =>
      r.jogadores.some((j) => j.participacaoId === pedroAntigo && j.presenca === "online"),
    );
    await expect(linhaDoJogador(mesa, "Pedro").getByText("Online", { exact: true })).toBeVisible();
    for (const r of observador.retratosDesde(marcaDaVolta)) expect(r.pedidos).toEqual([]);
    expect(observador.retrato().jogadores).toHaveLength(3);

    // o Pedro antigo ganha uma rodada, para a troca de celular ter vitórias a não passar
    for (const nome of ["Ana", "Pedro"]) await tecla(mesa, `ESCALAR ${nome}`).click();
    await rodadaGanhaPor(
      mesa,
      observador,
      { page: pedro, id: pedroAntigo },
      { page: ana, id: idAna },
    );
    await verVencedor({ telas: [mesa, telao], ganhou: pedro, perderam: [ana] }, "PEDRO");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Pedro")).toContainText("1 vitória");

    // 2. a bateria do Pedro acaba (CEN-15): o celular some, e pelo celular de outra pessoa o nome
    // "Pedro" ainda está em uso
    await celularDoPedro.close();
    await expect(linhaDoJogador(mesa, "Pedro").getByText("Offline", { exact: true })).toBeVisible();
    const pedroNovo = await pessoa(browser, "celular");
    await pedroNovo.goto(`/${codigo}`);
    await campoNome(pedroNovo).fill("Pedro");
    await tecla(pedroNovo, "ENTRAR").click();
    await expect(pedroNovo.getByText(nomeEmUso("Pedro"))).toBeVisible();
    await expect(aguardando(pedroNovo)).toHaveCount(0);
    expect(observador.retrato().pedidos).toEqual([]);

    // a mesa tira o Pedro antigo: some da mesa, do placar, do telão e do celular da Ana, e não
    // pode mais ser escalado (CEN-66)
    await tirarPelaMesa(mesa, "Pedro");
    const semPedro = await observador.esperar(
      (r) => !r.jogadores.some((j) => j.participacaoId === pedroAntigo),
    );
    expect(semPedro.escalacao).not.toContain(pedroAntigo);
    expect(semPedro.placar.map((l) => l.participacaoId)).not.toContain(pedroAntigo);
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Pedro")).toHaveCount(0);
    for (const page of [telao, ana]) await foraDaSala(page, "Pedro");

    // com o nome livre, o mesmo pedido vira um pedido novo, que a mesa aceita, e as vitórias do
    // antigo não passam
    await tecla(pedroNovo, "ENTRAR").click();
    await expect(aguardando(pedroNovo)).toBeVisible();
    await mesaAceita(mesa, "Pedro");
    await expect(online(pedroNovo)).toBeVisible();
    const idPedroNovo = idDe(observador, "Pedro");
    expect(idPedroNovo).not.toBe(pedroAntigo);
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Pedro")).toContainText("0 vitórias");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Pedro")).not.toContainText("1 vitória");
    await expect(linha(telao, "JOGADORES", "Pedro")).toBeVisible();

    // 3. o Zeca ganha uma rodada, é tirado e volta pelo mesmo celular: pede, é aceito e as vitórias
    // voltam com ele (CEN-19, RN-66)
    const zecaAntigo = idDe(observador, "Zeca");
    await tecla(mesa, "ESCALAR Zeca").click();
    await expect(escalados(mesa).getByRole("listitem")).toHaveCount(2);
    await rodadaGanhaPor(
      mesa,
      observador,
      { page: zeca, id: zecaAntigo },
      { page: ana, id: idAna },
    );
    await verVencedor({ telas: [mesa, telao], ganhou: zeca, perderam: [ana] }, "ZECA");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Zeca")).toContainText("1 vitória");

    await tirarPelaMesa(mesa, "Zeca");
    await expect(aviso(zeca, "Você saiu do jogo")).toBeVisible();
    await expect(campoNome(zeca)).toHaveValue("Zeca");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Zeca")).toHaveCount(0);
    for (const page of [telao, ana, pedroNovo]) await foraDaSala(page, "Zeca");
    await tecla(zeca, "ENTRAR").click();
    await expect(aguardando(zeca)).toBeVisible();
    await mesaAceita(mesa, "Zeca");
    await expect(online(zeca)).toBeVisible();
    expect(idDe(observador, "Zeca")).not.toBe(zecaAntigo);
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Zeca")).toContainText("1 vitória");

    // 4. celular emprestado (CEN-16): o Zeca sai do jogo e a Bia entra no celular dele como pessoa
    // nova
    const tokenDoZeca = await lerToken(zeca);
    await abrirMenu(zeca);
    await noMenu(zeca, "SAIR DO JOGO").click();
    await zeca.getByRole("alertdialog").getByRole("button", { name: "SAIR", exact: true }).click();
    await expect(campoNome(zeca)).toHaveValue("Zeca");
    await expect(linhaDoJogador(mesa, "Zeca")).toHaveCount(0);
    await observador.esperar((r) => !r.jogadores.some((j) => j.nome === "Zeca"));
    for (const page of [telao, ana, pedroNovo]) await foraDaSala(page, "Zeca");
    await tecla(zeca, OUTRA_PESSOA).click();
    await zeca
      .getByRole("alertdialog")
      .getByRole("button", { name: "TROCAR", exact: true })
      .click();
    await expect(campoNome(zeca)).toHaveValue("");
    await expect(tecla(zeca, OUTRA_PESSOA)).toHaveCount(0);
    expect(await lerToken(zeca)).not.toBe(tokenDoZeca);
    const bia = zeca;
    await campoNome(bia).fill("Bia");
    await tecla(bia, "ENTRAR").click();
    await expect(aguardando(bia)).toBeVisible();
    await mesaAceita(mesa, "Bia");
    await expect(online(bia)).toBeVisible();
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Bia")).toContainText("0 vitórias");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Zeca")).toHaveCount(0);

    // 5. a Ana vira "Aninha" pelo TROCAR NOME: o mesmo jogador, com o nome novo na mesa, no telão
    // e nos outros celulares (CEN-64)
    const painel = await abrirMenu(ana);
    await noMenu(ana, "TROCAR NOME").click();
    await campoNome(ana).fill("Aninha");
    await noMenu(ana, "SALVAR").click();
    await observador.esperar((r) =>
      r.jogadores.some((j) => j.participacaoId === idAna && j.nome === "Aninha"),
    );
    // o painel volta ao menu com o nome novo; fechado, a tecla do avatar também o diz
    await expect(painel.getByRole("heading", { name: "Aninha", exact: true })).toBeVisible();
    await expect(campoNome(ana)).toHaveCount(0);
    await ana.keyboard.press("Escape");
    await expect(painel).toHaveCount(0);
    await expect(tecla(ana, "Menu de Aninha")).toBeVisible();
    await expect(linhaDoJogador(mesa, "Aninha")).toBeVisible();
    await expect(linhaDoJogador(mesa, "Ana")).toHaveCount(0);
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Aninha")).toContainText("0 vitórias");
    for (const page of [telao, pedroNovo, bia]) {
      await expect(linha(page, "JOGADORES", "Aninha")).toBeVisible();
      await foraDaSala(page, "Ana");
    }
    expect(
      observador
        .retrato()
        .jogadores.map((j) => j.nome)
        .sort(),
    ).toEqual(["Aninha", "Bia", "Pedro"].sort());

    // 6. o Natan joga pelo celular logado (CEN-63): o navegador da mesa abre o link do jogo numa
    // aba nova e entra direto, sem pedido; a mesa o escala e ele joga a rodada (CEN-23)
    const natan = await mesa.context().newPage();
    await natan.goto(`/${codigo}`);
    await campoNome(natan).fill("Natan");
    let passouPorPedidos = false;
    const naSala = observador.esperar((r) => {
      passouPorPedidos ||= r.pedidos.some((p) => p.nome === "Natan");
      return r.jogadores.some((j) => j.nome === "Natan");
    });
    await tecla(natan, "ENTRAR").click();
    await naSala;
    expect(passouPorPedidos).toBe(false);
    await expect(online(natan)).toBeVisible();
    await expect(aguardando(natan)).toHaveCount(0);
    await expect(linhaDoJogador(mesa, "Natan").getByText("Online", { exact: true })).toBeVisible();
    await expect(tecla(mesa, "ACEITAR Natan")).toHaveCount(0);
    const idNatan = idDe(observador, "Natan");

    await tecla(mesa, "ESCALAR Natan").click();
    await expect(titulo(natan)).toHaveText("VOCÊ FOI ESCALADO!");
    await expect(escalados(mesa).getByRole("listitem")).toHaveCount(2);
    await natan.bringToFront();
    await rodadaGanhaPor(mesa, observador, { page: natan, id: idNatan }, { page: ana, id: idAna });
    await verVencedor({ telas: [mesa, telao], ganhou: natan, perderam: [ana] }, "NATAN");
    await expect(linha(mesa, "VITÓRIAS · MELHOR TEMPO", "Natan")).toContainText("1 vitória");
  } finally {
    observador.fechar();
  }
});
