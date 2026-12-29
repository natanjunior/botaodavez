import { FECHAMENTO, type Retrato, type RodadaVisivel } from "@bdv/domain";
import { afterEach, describe, expect, it } from "vitest";
import {
  esquecerMemorias,
  type MemoriaJogo,
  memoriaDe,
  registrarRetrato,
} from "./memoriaDaPagina.ts";
import { telaDoJogador } from "./telaDoJogador.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const CAB = { codigo: "K7M4Q", nomeJogo: "Noite" };
const AVATAR = { estilo: "x", semente: "y" };

function rodada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return {
    id: "r1",
    numero: 1,
    estado: "emAndamento",
    duracaoAmareloMs: 3000,
    escalados: ["ana", "pedro"],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

function fechada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return rodada({
    estado: "fechada",
    resultado: { tipo: "vencedor", vencedores: ["ana"], ordem: [], empate: null },
    ...parcial,
  });
}

function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    ...CAB,
    publico: "jogador",
    eu: "ana",
    jogadores: [],
    pedidos: [],
    escalacao: ["ana", "pedro"],
    bloqueioJogar: null,
    empate: null,
    rodada: null,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

/** Registra a sequência na memória da página e devolve a tela do último retrato. */
function viver(retratos: Retrato[], opcoes: { trocarNomeAberto?: boolean } = {}) {
  const memoria = memoriaDe("K7M4Q");
  for (const r of retratos) registrarRetrato(memoria, r, { conexao: 1, chegada: 0 });
  return tela(retratos.at(-1) ?? null, memoria, opcoes);
}

function tela(
  retrato: Retrato | null,
  memoria: MemoriaJogo,
  {
    trocarNomeAberto = false,
    fechamento = null,
  }: { trocarNomeAberto?: boolean; fechamento?: number | null } = {},
) {
  return telaDoJogador({ retrato, fechamento, memoria, trocarNomeAberto });
}

afterEach(esquecerMemorias);

describe("telaDoJogador", () => {
  it("cada retrato de entrada vira a tela de entrar certa", () => {
    const m = memoriaDe("K7M4Q");
    expect(tela({ tipo: "entrar", ...CAB }, m)).toEqual({ tipo: "entrar", motivo: "novo" });
    expect(tela({ tipo: "recusado", ...CAB }, m)).toEqual({ tipo: "entrar", motivo: "recusado" });
    expect(tela({ tipo: "fora", motivo: "saiu", ...CAB }, m)).toEqual({
      tipo: "entrar",
      motivo: "saiu",
    });
    expect(tela({ tipo: "fora", motivo: "removido", ...CAB }, m)).toEqual({
      tipo: "entrar",
      motivo: "removido",
    });
    expect(tela({ tipo: "aguardando", nome: "Ana", avatar: AVATAR, ...CAB }, m)).toEqual({
      tipo: "aguardando",
      nome: "Ana",
      avatar: AVATAR,
    });
    expect(tela({ tipo: "naoExiste" }, m)).toEqual({ tipo: "naoExiste" });
    expect(
      tela(
        {
          tipo: "fim",
          nomeJogo: "Noite",
          placar: [],
          posicoes: [],
          melhorDaNoite: null,
          eu: "ana",
        },
        m,
      ),
    ).toEqual({ tipo: "fim" });
  });

  it("fechamento 4404 e 4410 são naoExiste; 4400 é erroPrograma; sem retrato é carregando", () => {
    const m = memoriaDe("K7M4Q");
    const jogo = retratoJogo();
    expect(tela(jogo, m, { fechamento: FECHAMENTO.naoExiste })).toEqual({ tipo: "naoExiste" });
    expect(tela(jogo, m, { fechamento: FECHAMENTO.apagado })).toEqual({ tipo: "naoExiste" });
    expect(tela(jogo, m, { fechamento: FECHAMENTO.semOla })).toEqual({ tipo: "erroPrograma" });
    expect(tela(null, m)).toEqual({ tipo: "carregando" });
    expect(tela(null, m, { fechamento: FECHAMENTO.limite })).toEqual({ tipo: "carregando" });
  });

  it("escalado em rodada em andamento vê a rodada; fora dela, espectador", () => {
    expect(viver([retratoJogo(), retratoJogo({ rodada: rodada() })])).toEqual({
      tipo: "rodada",
      rodadaId: "r1",
      foraDesta: false,
    });
    esquecerMemorias();
    // CEN-17: aceito no meio da rodada.
    expect(
      viver([
        { tipo: "aguardando", nome: "Zeca", avatar: AVATAR, ...CAB },
        retratoJogo({ eu: "zeca", rodada: rodada() }),
      ]),
    ).toEqual({ tipo: "espectador", rodadaId: "r1" });
  });

  it("página recém-aberta na rodada vê rodada com foraDesta", () => {
    expect(viver([retratoJogo({ rodada: rodada() })])).toEqual({
      tipo: "rodada",
      rodadaId: "r1",
      foraDesta: true,
    });
  });

  it("resultado fica até a escalação mudar", () => {
    const resultado = {
      tipo: "resultado",
      rodadaId: "r1",
      revelar: true,
      escaladoParaProxima: false,
    };
    const antes = [
      retratoJogo(),
      retratoJogo({ rodada: rodada() }),
      retratoJogo({ rodada: fechada() }),
    ];
    expect(viver(antes)).toEqual(resultado);
    // Outro retrato com a mesma escalação (alguém entra na sala) mantém o resultado.
    expect(viver([retratoJogo({ rodada: fechada(), pedidos: [] })])).toEqual(resultado);
    expect(viver([retratoJogo({ rodada: fechada(), escalacao: ["ana", "zeca"] })])).toEqual({
      tipo: "escalado",
    });
  });

  it("escalação muda e volta a ser a mesma: não volta ao resultado", () => {
    const telas = [
      viver([retratoJogo({ rodada: rodada() }), retratoJogo({ rodada: fechada() })]),
      viver([retratoJogo({ rodada: fechada(), escalacao: ["ana", "zeca"] })]),
      viver([retratoJogo({ rodada: fechada(), escalacao: ["ana", "pedro"] })]),
    ];
    expect(telas[0]?.tipo).toBe("resultado");
    expect(telas[1]).toEqual({ tipo: "escalado" });
    expect(telas[2]).toEqual({ tipo: "escalado" });
  });

  it("CEN-61 · aceito depois da rodada fechada vai para a sala", () => {
    expect(
      viver([
        { tipo: "aguardando", nome: "Zeca", avatar: AVATAR, ...CAB },
        retratoJogo({ eu: "zeca", rodada: fechada() }),
      ]),
    ).toEqual({ tipo: "sala" });
  });

  it("recarregou depois do resultado de uma rodada em que jogou continua no resultado", () => {
    expect(viver([retratoJogo({ rodada: fechada() })])).toEqual({
      tipo: "resultado",
      rodadaId: "r1",
      revelar: false,
      escaladoParaProxima: false,
    });
  });

  it("espectador que viu a rodada vê o resultado", () => {
    expect(
      viver([
        retratoJogo({ eu: "zeca", rodada: rodada() }),
        retratoJogo({ eu: "zeca", rodada: fechada() }),
      ]),
    ).toEqual({ tipo: "resultado", rodadaId: "r1", revelar: true, escaladoParaProxima: false });
  });

  it("rodada parada vira parada", () => {
    expect(
      viver([
        retratoJogo({ rodada: rodada() }),
        retratoJogo({
          rodada: rodada({
            estado: "parada",
            resultado: { tipo: "parada", vencedores: [], ordem: [], empate: null },
          }),
        }),
      ]),
    ).toEqual({ tipo: "parada", rodadaId: "r1", escaladoParaProxima: false });
  });

  it("escalado sem rodada vira escalado; senão sala", () => {
    expect(viver([retratoJogo()])).toEqual({ tipo: "escalado" });
    esquecerMemorias();
    expect(viver([retratoJogo({ escalacao: ["pedro"] })])).toEqual({ tipo: "sala" });
  });

  it("trocar nome aberto substitui sala, escalado e resultado, nunca rodada", () => {
    const aberto = { trocarNomeAberto: true };
    expect(viver([retratoJogo({ escalacao: [] })], aberto)).toEqual({ tipo: "trocarNome" });
    esquecerMemorias();
    expect(viver([retratoJogo()], aberto)).toEqual({ tipo: "trocarNome" });
    esquecerMemorias();
    expect(viver([retratoJogo({ rodada: fechada() })], aberto)).toEqual({ tipo: "trocarNome" });
    esquecerMemorias();
    const parada = rodada({
      estado: "parada",
      resultado: { tipo: "parada", vencedores: [], ordem: [], empate: null },
    });
    expect(viver([retratoJogo({ rodada: parada })], aberto)).toEqual({ tipo: "trocarNome" });
    esquecerMemorias();
    expect(viver([retratoJogo(), retratoJogo({ rodada: rodada() })], aberto)).toEqual({
      tipo: "rodada",
      rodadaId: "r1",
      foraDesta: false,
    });
    expect(viver([retratoJogo({ eu: "zeca", rodada: rodada() })], aberto)).toEqual({
      tipo: "espectador",
      rodadaId: "r1",
    });
  });

  it("escalado durante a rodada vê o resultado com escaladoParaProxima", () => {
    expect(
      viver([
        retratoJogo({ eu: "zeca", rodada: rodada() }),
        retratoJogo({ eu: "zeca", rodada: rodada(), escalacao: ["ana", "pedro", "zeca"] }),
        retratoJogo({ eu: "zeca", rodada: fechada(), escalacao: ["ana", "pedro", "zeca"] }),
      ]),
    ).toEqual({ tipo: "resultado", rodadaId: "r1", revelar: true, escaladoParaProxima: true });
  });

  it("J-14 · a parada traz escaladoParaProxima quando a mesa escala durante a parada", () => {
    const parada = rodada({
      estado: "parada",
      resultado: { tipo: "parada", vencedores: [], ordem: [], empate: null },
    });
    const comZeca = ["ana", "pedro", "zeca"];
    expect(
      viver([
        retratoJogo({ eu: "zeca", rodada: rodada() }),
        retratoJogo({ eu: "zeca", rodada: rodada(), escalacao: comZeca }),
        retratoJogo({ eu: "zeca", rodada: parada, escalacao: comZeca }),
      ]),
    ).toEqual({ tipo: "parada", rodadaId: "r1", escaladoParaProxima: true });
    esquecerMemorias();
    // sem a escalação durante a rodada, a linha não aparece
    expect(
      viver([
        retratoJogo({ eu: "zeca", rodada: rodada() }),
        retratoJogo({ eu: "zeca", rodada: parada }),
      ]),
    ).toEqual({ tipo: "parada", rodadaId: "r1", escaladoParaProxima: false });
  });
});
