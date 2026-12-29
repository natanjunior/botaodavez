import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  FECHAMENTO,
  projetar,
  type Resposta,
  type Retrato,
  reduzir,
} from "@bdv/domain";
import { beforeEach, describe, expect, it } from "vitest";
import {
  chaveDoTelao,
  esquecerMemorias,
  type MemoriaJogo,
  memoriaDe,
  registrarRetrato,
} from "../jogador/memoriaDaPagina.ts";
import { efeitosDoTelao, telaDoTelao } from "./telaDoTelao.ts";

const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const quem = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const t = (ms: number): Resposta => ({ tipo: "tempo", ms });
const Q: Resposta = { tipo: "queimou" };

const NOITE = new Date(2026, 11, 24, 22, 0).getTime();
const SEGREDO = "abcdefghijklmnopqrstuv"; // 22 caracteres base64url

/** O telão vivido: o estado do domínio, a memória da página e cada retrato registrado na ordem. */
let estado: EstadoJogo;
let memoria: MemoriaJogo;
let retrato: Retrato;
let conexao = 1;

function ver(): Retrato {
  retrato = projetar(estado, { tipo: "telao" });
  registrarRetrato(memoria, retrato, { conexao, chegada: 0 });
  return retrato;
}

/** Aplica o comando no domínio; `olhando` = o telão recebe o retrato dessa mudança. */
function fazer(ator: Ator, comando: Comando, olhando = true): void {
  // a resposta chega depois do amarelo e do verde: qualquer tempo passa no anti-trapaça (S-05)
  const agora = comando.tipo === "responder" ? NOITE + 12_400 : NOITE;
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  estado = saida.estado;
  if (olhando) ver();
}

/** Jogo com essas pessoas ativas e online; o telão ainda não abriu. */
function jogoCom(ids: string[]): void {
  estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  for (const id of ids) {
    const nome = id.charAt(0).toUpperCase() + id.slice(1);
    fazer(
      SISTEMA,
      {
        tipo: "pedirEntrada",
        participacaoId: id,
        identidade: `id-${id}`,
        nome,
        avatar: { estilo: "fun-emoji", semente: nome },
        organizador: false,
      },
      false,
    );
    fazer(ORG, { tipo: "aceitar", participacaoId: id }, false);
  }
}

function abrirTelao(): void {
  ver();
}

const escalar = (ids: string[], olhando = true) =>
  fazer(ORG, { tipo: "escalar", participacaoIds: ids }, olhando);
const jogar = (rodadaId: string, olhando = true) =>
  fazer(ORG, { tipo: "jogar", rodadaId, sorteio: 0.45 }, olhando);
const responder = (id: string, rodadaId: string, resposta: Resposta, olhando = true) =>
  fazer(quem(id), { tipo: "responder", rodadaId, resposta }, olhando);

function disputar(rodadaId: string, respostas: Record<string, Resposta>, olhando = true): void {
  escalar(Object.keys(respostas), olhando);
  jogar(rodadaId, olhando);
  for (const [id, resposta] of Object.entries(respostas))
    responder(id, rodadaId, resposta, olhando);
}

function tela(opcoes: { segredo?: string | null; fechamento?: number | null } = {}) {
  return telaDoTelao({
    segredo: opcoes.segredo === undefined ? SEGREDO : opcoes.segredo,
    retrato,
    fechamento: opcoes.fechamento ?? null,
    memoria,
  });
}

beforeEach(() => {
  esquecerMemorias();
  memoria = memoriaDe(chaveDoTelao("K7M4Q"));
  conexao = 1;
});

describe("telaDoTelao", () => {
  it("sem segredo, ou fora do TOKEN_VALIDO, é linkInvalido", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    expect(tela({ segredo: null })).toEqual({ tipo: "linkInvalido" });
    expect(tela({ segredo: "abc" })).toEqual({ tipo: "linkInvalido" });
    expect(tela({ segredo: `${SEGREDO}x` })).toEqual({ tipo: "linkInvalido" });
    expect(tela()).toEqual({ tipo: "parado" });
  });

  it("O-12 · 4400 é erroPrograma; 4404 e 4410 são link inválido", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    for (const fechamento of [FECHAMENTO.naoExiste, FECHAMENTO.apagado])
      expect(tela({ fechamento })).toEqual({ tipo: "linkInvalido" });
    expect(tela({ fechamento: FECHAMENTO.semOla })).toEqual({ tipo: "erroPrograma" });
    // Os que reconectam mantêm o último retrato.
    expect(tela({ fechamento: FECHAMENTO.limite })).toEqual({ tipo: "parado" });
  });

  it("sem retrato ainda é carregando; retrato naoExiste é linkInvalido", () => {
    expect(telaDoTelao({ segredo: SEGREDO, retrato: null, fechamento: null, memoria })).toEqual({
      tipo: "carregando",
    });
    expect(
      telaDoTelao({ segredo: SEGREDO, retrato: { tipo: "naoExiste" }, fechamento: null, memoria }),
    ).toEqual({ tipo: "linkInvalido" });
  });

  it("CEN-51 · parado sem rodada", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    expect(tela()).toEqual({ tipo: "parado" });
    escalar(["ana", "pedro"]);
    expect(tela()).toEqual({ tipo: "parado" });
  });

  it("CEN-52 · rodada em andamento", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    escalar(["ana", "pedro"]);
    jogar("r1");
    expect(tela()).toEqual({ tipo: "rodada", rodadaId: "r1" });
    responder("ana", "r1", t(300));
    expect(tela()).toEqual({ tipo: "rodada", rodadaId: "r1" });
  });

  it("revelação com pausa quando viu a rodada nesta conexão", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    disputar("r1", { ana: t(300), pedro: t(400) });
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r1", comPausa: true });
  });

  it("sem pausa quando abriu depois do fim", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(400) }, false);
    abrirTelao();
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r1", comPausa: false });
  });

  it("sem pausa quando viu a rodada em andamento só noutra conexão", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    escalar(["ana", "pedro"]);
    jogar("r1");
    conexao = 2;
    responder("ana", "r1", t(300), false);
    responder("pedro", "r1", t(400));
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r1", comPausa: false });
  });

  it("CEN-47 · revelação do desempate aparece", () => {
    jogoCom(["ana", "pedro", "bia"]);
    abrirTelao();
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    // Empate pendente também é revelação (EMPATE!, sem vitória).
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r1", comPausa: true });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    expect(tela()).toEqual({ tipo: "rodada", rodadaId: "r2" });
    responder("ana", "r2", t(280));
    responder("pedro", "r2", t(350));
    // A escalação continua a original (os três) e só os empatados disputaram.
    expect(retrato.tipo === "jogo" && retrato.escalacao).toEqual(["ana", "pedro", "bia"]);
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r2", comPausa: true });
  });

  it("CEN-44 · volta ao parado quando a escalação muda depois do resultado", () => {
    jogoCom(["ana", "pedro", "bia"]);
    abrirTelao();
    disputar("r1", { ana: t(300), pedro: t(400) });
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r1", comPausa: true });
    escalar(["ana", "pedro", "bia"]);
    expect(tela()).toEqual({ tipo: "parado" });
    // Voltar à mesma escalação não traz o resultado de volta.
    escalar(["ana", "pedro"]);
    expect(tela()).toEqual({ tipo: "parado" });
    // Rodada nova também tira o resultado.
    jogar("r2");
    expect(tela()).toEqual({ tipo: "rodada", rodadaId: "r2" });
  });

  it("parada e ninguém", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    escalar(["ana", "pedro"]);
    jogar("r1");
    fazer(ORG, { tipo: "parar" });
    expect(tela()).toEqual({ tipo: "parada", rodadaId: "r1" });

    jogar("r2");
    responder("ana", "r2", Q);
    responder("pedro", "r2", Q);
    expect(retrato.tipo === "jogo" && retrato.rodada?.resultado?.tipo).toBe("ninguem");
    expect(tela()).toEqual({ tipo: "revelacao", rodadaId: "r2", comPausa: true });
  });

  it("CEN-54 · fim", () => {
    jogoCom(["ana", "pedro"]);
    abrirTelao();
    disputar("r1", { ana: t(300), pedro: t(400) });
    fazer(ORG, { tipo: "encerrar" });
    expect(retrato.tipo).toBe("fim");
    expect(tela()).toEqual({ tipo: "fim" });
  });
});

describe("efeitosDoTelao", () => {
  it("efeitosDoTelao: virada para dividido dá vitória e confete; empate pendente, ninguém e parada não dão nada", () => {
    jogoCom(["ana", "pedro", "bia"]);
    abrirTelao();
    escalar(["ana", "pedro", "bia"]);
    jogar("r1");
    responder("ana", "r1", t(300));
    responder("pedro", "r1", t(300));
    let anterior = retrato;
    responder("bia", "r1", t(500));
    // Empate pendente: nada.
    expect(efeitosDoTelao(anterior, retrato)).toEqual([]);

    anterior = retrato;
    fazer(ORG, { tipo: "dividirEmpate" });
    expect(efeitosDoTelao(anterior, retrato)).toEqual([
      { tipo: "som", som: "vitoria" },
      { tipo: "confete" },
    ]);
    // O mesmo retrato de novo (reconexão) não repete.
    expect(efeitosDoTelao(retrato, retrato)).toEqual([]);
    // Sem retrato anterior (abriu já dividido): nada.
    expect(efeitosDoTelao(null, retrato)).toEqual([]);

    // Ninguém.
    jogar("r2");
    responder("ana", "r2", Q);
    anterior = retrato;
    responder("pedro", "r2", Q);
    responder("bia", "r2", Q);
    expect(efeitosDoTelao(anterior, retrato)).toEqual([]);

    // Parada.
    jogar("r3");
    anterior = retrato;
    fazer(ORG, { tipo: "parar" });
    expect(efeitosDoTelao(anterior, retrato)).toEqual([]);

    // Vencedor normal: a vitória é do useRevelacao, não daqui.
    jogar("r4");
    responder("ana", "r4", t(200));
    responder("pedro", "r4", t(300));
    anterior = retrato;
    responder("bia", "r4", t(400));
    expect(efeitosDoTelao(anterior, retrato)).toEqual([]);
  });
});
