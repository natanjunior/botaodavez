/**
 * A jornada 2 da festa (spec E6 §6.2): as quedas na sala e na rodada com as telas de verdade. A
 * mesa é uma aba do computador do Natan; a Ana, o Pedro e a Vó Maria têm cada um o seu celular,
 * com a rede sob controle (`controlarRede(page, "ambos")`, como um celular que perde o Wi-Fi). O
 * observador é um socket de organizador que só ouve.
 */
import { expect, type Page } from "@playwright/test";
import { lerSonda, noBotao } from "../comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  entrarComoOrganizador,
  linhaDoJogador,
  test,
} from "../comum/apoio-mesa.ts";
import { PRAZO_PRESENCA_MS, PRAZO_RECONEXAO_MS } from "../comum/constantes.ts";
import { criarJogoE2e, type RetratoJogo } from "../comum/mesa.ts";
import { type Observador, observar } from "../comum/observador.ts";
import { controlarRede, type Rede } from "../comum/rede.ts";
import { linhaDoCard, reconectando, tecla, titulo } from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

const FORA_DESTA = "Você ficou fora desta rodada";
/**
 * A trava do servidor fecha a rodada com quem está online sem resposta: 1,5 s de amarelo, 10 s
 * de verde e 3 s de folga (`prazoDaRodada` do domain), mais a folga do CI. É o teto para ver a
 * rodada fechada.
 */
const PRAZO_DA_TRAVA_MS = 20_000;

/** "21:40" no fuso desta máquina, o mesmo do navegador (D-77). */
const horaDe = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(ms);

/** A linha de uma lista da tela, achada pelo nome inteiro da pessoa. */
const linha = (page: Page, lista: string, nome: string) =>
  page
    .getByRole("list", { name: lista, exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

/** As linhas da ORDEM DE CHEGADA da tela. */
const ordem = (page: Page) =>
  page.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true }).getByRole("listitem");

/** O aviso da mesa pela peça: o `Aviso` repete o texto na região viva. */
/** O apoio da RODADA da mesa (o "Aguardando <nome> (offline)" mora nele, embaixo das teclas). */
const avisoDaMesa = (mesa: Page, texto: string) =>
  mesa.locator(".rodada-apoio", { hasText: texto });

/** O título do resultado que a mesa mostra para o retrato fechado (vencedor ou empate). */
function tituloDoResultado(retrato: RetratoJogo): string {
  const resultado = retrato.rodada?.resultado;
  if (resultado?.tipo !== "vencedor") return "EMPATE!";
  const nome = retrato.jogadores.find((j) => j.participacaoId === resultado.vencedores[0])?.nome;
  return `${(nome ?? "").toLocaleUpperCase("pt-BR")} VENCEU!`;
}

/** Espera a rodada fechar com um tempo de cada um. */
function fechadaComTempos(observador: Observador, ids: readonly string[]): Promise<RetratoJogo> {
  return observador.esperar(
    (r) =>
      r.rodada?.estado === "fechada" &&
      ids.every((id) => r.rodada?.respostas[id]?.tipo === "tempo"),
  );
}

/**
 * O resultado no celular de `eu` (spec R1 §7.4): quem ganhou vê VOCÊ GANHOU! sem a linha do
 * vencedor (N14); quem perdeu, a linha compacta com o tempo do vencedor; no empate, a linha do
 * empate.
 */
async function verResultadoNoCelular(page: Page, retrato: RetratoJogo, eu: string): Promise<void> {
  const resultado = retrato.rodada?.resultado;
  if (resultado?.tipo !== "vencedor") {
    await expect(linhaDoCard(page)).toHaveText("EMPATE! O organizador vai decidir");
  } else if (resultado.vencedores.includes(eu)) {
    await expect(tecla(page, "VOCÊ GANHOU!")).toBeVisible();
    await expect(linhaDoCard(page)).toHaveCount(0);
  } else {
    await expect(linhaDoCard(page)).toHaveText(
      new RegExp(`^${tituloDoResultado(retrato)} \\d,\\d{3}$`),
    );
  }
}

/**
 * A luz RECONECTANDO do card do jogo à vista (a prova de que o `toBeHidden` depois não é à toa) e
 * a volta para ONLINE.
 */
async function reconecta(page: Page, rede: Rede): Promise<void> {
  await expect(reconectando(page)).toBeVisible();
  await rede.voltar();
  // a meta de 10 (D-93): reconecta em menos de 5 s, com a folga do CI
  await expect(reconectando(page)).toBeHidden({ timeout: PRAZO_RECONEXAO_MS });
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
}

test("CEN-18 · CEN-22 · CEN-37 · CEN-38 · CEN-39 · CEN-40 · CEN-41 · CEN-42 · CEN-65 · quedas na sala e na rodada com todas as telas", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);

  // 1. a mesa e os três celulares na sala, cada rede sob controle antes do `goto`
  let mesa = await pessoa(browser, "mesa");
  await entrarComoOrganizador(mesa);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(mesa, codigo);
  const observador = await observar(codigo);
  try {
    const entrar = async (nome: string): Promise<{ page: Page; rede: Rede }> => {
      const page = await pessoa(browser, "celular");
      const rede = await controlarRede(page, "ambos");
      await celularEntra(page, codigo, nome);
      await mesaAceita(mesa, nome);
      await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
      return { page, rede };
    };
    const { page: ana, rede: redeAna } = await entrar("Ana");
    const { page: pedro, rede: redePedro } = await entrar("Pedro");
    const { page: vo, rede: redeVo } = await entrar("Vó Maria");
    const idDe = (nome: string) => {
      const id = observador.retrato().jogadores.find((j) => j.nome === nome)?.participacaoId;
      if (id === undefined) throw new Error(`O observador não vê ${nome}`);
      return id;
    };
    const idAna = idDe("Ana");
    const idPedro = idDe("Pedro");
    const idVo = idDe("Vó Maria");
    const celulares = [ana, pedro, vo];

    // 2. a rede da Ana cai na sala: OFFLINE com o visto por último em menos de 3 s (CEN-18,
    // CEN-65, meta de 10), e a mesa escala os três com JOGAR SEM ANA (CEN-22)
    const linhaAna = linhaDoJogador(mesa, "Ana");
    const antes = Date.now();
    await redeAna.cair();
    await expect(linhaAna.getByText("Offline", { exact: true })).toBeVisible({
      timeout: PRAZO_PRESENCA_MS,
    });
    const visto = linhaAna.getByText(/^visto por último às \d{2}:\d{2}$/);
    await expect(visto).toBeVisible({ timeout: PRAZO_PRESENCA_MS });
    // a hora é a da queda (antes e depois: o teste pode cruzar o minuto)
    expect([antes, Date.now()].map((ms) => `visto por último às ${horaDe(ms)}`)).toContain(
      await visto.textContent(),
    );
    for (const nome of ["Ana", "Pedro", "Vó Maria"]) {
      await tecla(mesa, `ESCALAR ${nome}`).click();
    }
    const jogar = tecla(mesa, "JOGAR");
    await expect(jogar).toHaveAttribute("aria-disabled", "true");
    await expect(jogar).toHaveAccessibleDescription("Ana está offline");
    await expect(tecla(mesa, "JOGAR SEM ANA")).toBeVisible();

    // 3. a rede da Ana volta: reconecta em menos de 5 s, ONLINE na mesa e a JOGAR destrava
    await reconecta(ana, redeAna);
    await expect(linhaAna.getByText("Online", { exact: true })).toBeVisible();
    await expect(visto).toHaveCount(0);
    await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
    await expect(tecla(mesa, "JOGAR SEM ANA")).toHaveCount(0);
    await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");

    // 4 e 5. JOGAR com os três: a Ana e o Pedro tocam logo no verde; a rede da Vó Maria cai no
    // amarelo, antes de ela tocar
    const amareloVo = noBotao(vo, "ESPERA");
    const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    // o Pedro toca no verde e a rede dele cai no mesmo instante (CEN-37)
    const pedroTocaECai = noBotao(pedro, "JÁ!", { tocar: true, prazoMs: 15_000 }).then(() =>
      redePedro.cair(),
    );
    await jogar.click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await amareloVo;
    await redeVo.cair();
    await pedroTocaECai;
    await anaToca;
    await expect(tecla(pedro, "APERTOU")).toBeVisible();

    // sem rede, o verde da Vó Maria chega pelo relógio do celular dela, e ela toca
    await noBotao(vo, "JÁ!", { tocar: true });
    await expect(tecla(vo, "APERTOU")).toBeVisible();
    // a rodada espera a Vó Maria, offline: o aviso e o FECHAR SEM dela, e o resultado ainda não
    // sai (CEN-38, CEN-40)
    await expect(avisoDaMesa(mesa, "Aguardando Vó Maria (offline)")).toBeVisible({
      timeout: PRAZO_PRESENCA_MS,
    });
    await expect(tecla(mesa, "FECHAR SEM VÓ MARIA")).toBeVisible();
    await expect(titulo(mesa)).toHaveCount(0);
    await observador.esperar((r) => r.rodada?.respostas[idAna]?.tipo === "tempo");
    expect(observador.retrato().rodada?.estado).toBe("emAndamento");
    expect(observador.retrato().rodada?.respostas[idVo]).toBeUndefined();

    // a Vó Maria volta antes do FECHAR e vale o que o celular dela mediu (CEN-39)
    await reconecta(vo, redeVo);
    await observador.esperar((r) => r.rodada?.respostas[idVo]?.tipo === "tempo");
    await expect(avisoDaMesa(mesa, "Aguardando Vó Maria (offline)")).toHaveCount(0);
    await expect(tecla(mesa, "FECHAR SEM VÓ MARIA")).toHaveCount(0);

    // o Pedro volta, e o tempo dele chega à mesa (CEN-37); a rodada fecha com os três
    await reconecta(pedro, redePedro);
    const primeira = await fechadaComTempos(observador, [idAna, idPedro, idVo]);
    await expect(titulo(mesa)).toHaveText(tituloDoResultado(primeira));
    await expect(ordem(mesa)).toHaveCount(3);
    await expect(tecla(mesa, "FECHAR SEM VÓ MARIA")).toHaveCount(0);

    // 6. outra rodada: a mesa fecha a aba no meio (CEN-42); a rodada segue nos celulares e o
    // resultado sai sem ela
    const amarelos = celulares.map((page) => noBotao(page, "ESPERA"));
    const toques = celulares.map((page) => noBotao(page, "JÁ!", { tocar: true, prazoMs: 15_000 }));
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await Promise.all(amarelos);
    const contextoDaMesa = mesa.context();
    await mesa.close();
    await Promise.all(toques);
    const segunda = await fechadaComTempos(observador, [idAna, idPedro, idVo]);
    expect(segunda.rodada?.id).not.toBe(primeira.rodada?.id);
    for (const [page, id] of [
      [ana, idAna],
      [pedro, idPedro],
      [vo, idVo],
    ] as const) {
      await verResultadoNoCelular(page, segunda, id);
    }
    // ao reabrir numa aba nova do mesmo navegador, a mesa mostra o estado atual
    mesa = await contextoDaMesa.newPage();
    await abrirMesaNaPagina(mesa, codigo);
    await expect(mesa.getByRole("heading", { level: 2, name: "RODADA 2" })).toBeVisible();
    await expect(titulo(mesa)).toHaveText(tituloDoResultado(segunda));
    await expect(ordem(mesa)).toHaveCount(3);
    await expect(tecla(mesa, "JOGAR OUTRA VEZ")).toBeVisible();

    // 7. a Ana recarrega no meio de outra rodada e fica fora dela (CEN-41, D-65)
    const amareloAna = noBotao(ana, "ESPERA");
    const toquesDosOutros = [pedro, vo].map((page) =>
      noBotao(page, "JÁ!", { tocar: true, prazoMs: 15_000 }),
    );
    await tecla(mesa, "JOGAR OUTRA VEZ").click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    await amareloAna;
    const marca = observador.marca();
    await ana.reload();
    await expect(titulo(ana)).toHaveText(FORA_DESTA);
    await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
    await Promise.all(toquesDosOutros);
    await observador.esperar(
      (r) =>
        r.rodada?.respostas[idPedro]?.tipo === "tempo" &&
        r.rodada?.respostas[idVo]?.tipo === "tempo",
    );
    // os outros já viram o verde: a Ana, de volta e online, segue sem botão e não manda nada
    await expect(tecla(ana, "JÁ!")).toHaveCount(0);
    expect(observador.retrato().rodada?.estado).toBe("emAndamento");
    expect(observador.retrato().rodada?.respostas[idAna]).toBeUndefined();

    // a rede da Ana cai antes da trava (14,5 s desde o JOGAR): só quem está offline tem FECHAR
    // SEM, e a trava não corta quem está offline (C-16b), então quem fecha é a mesa (CEN-40)
    await redeAna.cair();
    await expect(tecla(mesa, "FECHAR SEM ANA")).toBeVisible({ timeout: PRAZO_PRESENCA_MS });
    expect(observador.retrato().rodada?.respostas[idAna]).toBeUndefined();
    await tecla(mesa, "FECHAR SEM ANA").click();
    const terceira = await observador.esperar(
      (r) => r.rodada?.estado === "fechada" && r.rodada.id !== segunda.rodada?.id,
      PRAZO_DA_TRAVA_MS,
    );
    await expect(tecla(mesa, "FECHAR SEM ANA")).toHaveCount(0);
    expect(terceira.rodada?.respostas[idAna]?.tipo).toBe("naoApertou");
    expect(terceira.rodada?.resultado?.vencedores).not.toContain(idAna);
    // nenhum retrato desde a recarga trouxe uma resposta da Ana além do não apertou do servidor
    for (const r of observador.retratosDesde(marca)) {
      const resposta = r.rodada?.respostas[idAna];
      if (resposta !== undefined) expect(resposta.tipo).toBe("naoApertou");
    }
    expect((await lerSonda(ana)).respostas).toBe(0);
    await expect(titulo(mesa)).toHaveText(tituloDoResultado(terceira));
    await expect(linha(mesa, "ORDEM DE CHEGADA", "Ana")).toContainText("NÃO APERTOU");
  } finally {
    observador.fechar();
  }
});
