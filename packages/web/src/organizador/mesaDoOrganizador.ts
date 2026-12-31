import {
  CONFIG_JOGO_PADRAO,
  type DadosAvatar,
  type ItemOrdemVisivel,
  type ItemPlacar,
  type PedidoVisivel,
  type Recusa,
  type Retrato,
  type RodadaVisivel,
} from "@bdv/domain";
import type { TomMensagem } from "../componentes/DisplayMensagem.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { type MemoriaJogo, resultadoValendo } from "../jogador/memoriaDaPagina.ts";
import { EMPATE, NINGUEM_VENCEU, RODADA_PARADA, rodadaN, venceu } from "../jogador/textos.ts";
import { juntarNomes, vistoPorUltimo } from "./formato.ts";
import {
  CONSEQUENCIA_EMPATE,
  continuamEmpatados,
  DESEMPATE,
  DIVIDIR_DOIS,
  dividirN,
  ESCALE_DOIS,
  estaoOffline,
  fecharSem,
  jogarSem,
  RECUSA_GENERICA,
  SAIU_ALGUEM,
  SEM_CONEXAO,
  SEM_VENCEDOR,
  saiuDoJogo,
  venceram,
} from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

export type FaseMesa = "livre" | "emAndamento" | "resultado" | "parada";
/** Livre: `online`/`offline` pela presença. Em andamento: os cinco outros (`offline` e `aguardando` só sem resposta). */
export type SinalEscalado =
  | "online"
  | "apertou"
  | "queimou"
  | "naoApertou"
  | "offline"
  | "aguardando";
export type LinhaJogador = {
  id: string;
  nome: string;
  avatar: DadosAvatar;
  presenca: "online" | "offline";
  detalhe: string | null;
  escalado: boolean;
};
export type EscaladoNaRodada = {
  id: string;
  nome: string;
  avatar: DadosAvatar;
  sinal: SinalEscalado;
};
export type Trava = { pode: boolean; motivo: string | null };
export type VistaMesa = {
  fase: FaseMesa;
  /** Motivo comum de toda tecla de comando sem conexão ("Sem conexão com o servidor"), ou null. */
  semConexao: string | null;
  /** "RODADA 3" · "DESEMPATE" · "RODADA". */
  titulo: string;
  jogar: Trava & {
    /** false com a rodada em andamento. */
    aparece: boolean;
    /** true nas fases resultado e parada (JOGAR OUTRA VEZ). */
    outraVez: boolean;
    /**
     * `ids`: a escalação nova, **sem** os indisponíveis. "JOGAR SEM ANA" · "JOGAR SEM ELES"; só se
     * sobram ≥ 2. Sem conexão continua aqui (o aviso do offline vale); a tecla trava por `semConexao`.
     */
    semQuem: { ids: string[]; tecla: string } | null;
    /** "Jogar de novo deixa o empate sem vencedor." com empate pendente. */
    consequencia: string | null;
  };
  parar: Trava & { aparece: boolean };
  linhas: LinhaJogador[];
  pedidos: PedidoVisivel[];
  /** Os da rodada (em andamento) ou da escalação (fora dela), sem id órfão. */
  escalados: EscaladoNaRodada[];
  /**
   * FECHAR SEM PEDRO na rodada em andamento, para os escalados sem resposta: os offline (CEN-38)
   * e, passada a trava, os online, que só podem ter voltado de uma queda (RN-20).
   */
  aguardando: { id: string; nome: string; tecla: string }[];
  /** `Date.now()` em que a trava passa, para redesenhar a mesa; null sem trava pela frente. */
  travaEm: number | null;
  resultado: {
    tipo: "vencedor" | "empate" | "ninguem" | "parada";
    /** Vencedor e empate dividido → `vitoria`; empate pendente → `empate`; ninguém → `semVencedor`; parada → `parada`. */
    tom: TomMensagem;
    /** "ANA VENCEU!" · "EMPATE!" · "ANA E PEDRO VENCERAM!" · "NINGUÉM VENCEU" · "RODADA PARADA". */
    titulo: string;
    /** Nomes do empate · "Sem vencedor" na parada. */
    apoio: string | null;
    /** Só na vitória. */
    avatar: DadosAvatar | null;
    valor: string | null;
    /** Todos, com os tempos (D-26: a mesa vê tudo). */
    ordem: ItemOrdemVisivel[];
  } | null;
  empate: {
    nomes: string[];
    /** "OS DOIS GANHAM" · "OS 3 GANHAM". */
    dividir: string;
    /** Motivo do `bloqueio`, ex. "Pedro está offline". */
    desempatar: Trava;
    /** "Ana e Pedro continuam empatados." (D-79), ou null. */
    voltouAPendente: string | null;
  } | null;
  placar: ItemPlacar[];
};

const LIVRE: Trava = { pode: true, motivo: null };

/** O que a mesa desenha a partir do retrato do organizador e da memória da página (spec §6.5). */
export function mesaDoOrganizador(e: {
  retrato: RetratoJogo;
  memoria: MemoriaJogo;
  agora: number;
  conectada: boolean;
}): VistaMesa {
  const { retrato, memoria, agora, conectada } = e;
  const semConexao = conectada ? null : SEM_CONEXAO;
  const porId = new Map(retrato.jogadores.map((j) => [j.participacaoId, j]));
  /** Quem saiu ou foi tirado não está em `jogadores`; o nome dele ainda está na ordem da rodada. */
  const naOrdem = new Map(
    (retrato.rodada?.resultado?.ordem ?? []).map((i) => [i.participacaoId, i.nome]),
  );
  const nomeDe = (id: string): string | undefined => porId.get(id)?.nome ?? naOrdem.get(id);
  const nomesDe = (ids: readonly string[]) => ids.flatMap((id) => nomeDe(id) ?? []);
  const travar = (recusa: Recusa | null): Trava =>
    semConexao !== null
      ? { pode: false, motivo: semConexao }
      : recusa === null
        ? LIVRE
        : { pode: false, motivo: motivoDaTrava(recusa, (id) => porId.has(id), nomesDe) };

  const rodada = retrato.rodada;
  const fase = faseDa(retrato, memoria);
  const empate = retrato.empate;

  const trava = travar(retrato.bloqueioJogar);
  const jogar: VistaMesa["jogar"] = {
    ...trava,
    aparece: fase !== "emAndamento",
    outraVez: fase === "resultado" || fase === "parada",
    semQuem: semQuem(retrato, nomesDe),
    consequencia: empate !== null && fase !== "emAndamento" ? CONSEQUENCIA_EMPATE : null,
  };

  const emAndamento = fase === "emAndamento" && rodada !== null ? rodada : null;
  const escalados = (emAndamento?.escalados ?? retrato.escalacao).flatMap(
    (id): EscaladoNaRodada[] => {
      const j = porId.get(id);
      if (j === undefined) return [];
      const sinal = emAndamento === null ? j.presenca : sinalNaRodada(emAndamento, id, j.presenca);
      return [{ id, nome: j.nome, avatar: j.avatar, sinal }];
    },
  );

  const fimDaTrava = travaDa(emAndamento, memoria);
  const passouDaTrava = fimDaTrava !== null && agora >= fimDaTrava;

  return {
    fase,
    semConexao,
    titulo: rodada === null || fase === "livre" ? "RODADA" : tituloDa(rodada),
    jogar,
    parar: { ...travar(null), aparece: fase === "emAndamento" },
    linhas: retrato.jogadores.map((j) => ({
      id: j.participacaoId,
      nome: j.nome,
      avatar: j.avatar,
      presenca: j.presenca,
      detalhe:
        j.presenca === "offline" && j.vistoPorUltimo !== null
          ? vistoPorUltimo(j.vistoPorUltimo, agora)
          : null,
      escalado: retrato.escalacao.includes(j.participacaoId),
    })),
    pedidos: retrato.pedidos,
    escalados,
    aguardando: escalados
      .filter(
        (x) =>
          emAndamento !== null &&
          (x.sinal === "offline" || (x.sinal === "aguardando" && passouDaTrava)),
      )
      .map((x) => ({ id: x.id, nome: x.nome, tecla: fecharSem(x.nome) })),
    travaEm: passouDaTrava ? null : fimDaTrava,
    resultado:
      (fase === "resultado" || fase === "parada") && rodada !== null ? resultadoDa(rodada) : null,
    empate:
      empate === null
        ? null
        : (() => {
            const nomes = nomesDe(empate.vencedores);
            const n = empate.vencedores.length;
            // Sem o nome de algum empatado, a frase sairia com uma pessoa a menos: melhor não dizer.
            const completo = nomes.length === n;
            return {
              nomes,
              dividir: n === 2 ? DIVIDIR_DOIS : dividirN(n),
              desempatar: travar(empate.bloqueio),
              voltouAPendente:
                empate.rodadaId !== rodada?.id && completo ? continuamEmpatados(nomes) : null,
            };
          })(),
    placar: retrato.placar,
  };
}

/**
 * Quando o servidor já cortou quem não caiu: amarelo, verde e folga contados de quando a mesa viu
 * a rodada (nunca antes do começo no servidor). Daí em diante, escalado online sem resposta é
 * quem voltou de uma queda, que o servidor não corta (RN-20). A mesa não recebe `iniciadaEm` nem
 * a config do jogo.
 */
function travaDa(rodada: RodadaVisivel | null, memoria: MemoriaJogo): number | null {
  if (rodada === null) return null;
  const vista = memoria.vistaEm.get(rodada.id);
  if (vista === undefined) return null;
  const { limiteVerdeMs, folgaRodadaMs } = CONFIG_JOGO_PADRAO;
  return vista + rodada.duracaoAmareloMs + limiteVerdeMs + folgaRodadaMs;
}

function faseDa(retrato: RetratoJogo, memoria: MemoriaJogo): FaseMesa {
  const rodada = retrato.rodada;
  if (rodada === null) return "livre";
  if (rodada.estado === "emAndamento") return "emAndamento";
  if (!resultadoValendo(memoria, rodada.id, retrato.escalacao)) return "livre";
  return rodada.estado === "parada" ? "parada" : "resultado";
}

function tituloDa(rodada: RodadaVisivel): string {
  return rodada.desempateDe !== null ? DESEMPATE : rodadaN(rodada.numero);
}

/**
 * Por que a tecla trava, escrito para quem joga (CEN-20, CEN-22). No `escaladoIndisponivel`,
 * quem não está mais ativo (empatado que saiu ou foi tirado) pesa mais que quem está offline:
 * esse não volta, e "tenta de novo" nunca destravaria.
 */
function motivoDaTrava(
  recusa: Recusa,
  ativo: (id: string) => boolean,
  nomesDe: (ids: readonly string[]) => string[],
): string {
  if (recusa.codigo === "minimoDois") return ESCALE_DOIS;
  if (recusa.codigo === "escaladoIndisponivel") {
    const ids = recusa.ids ?? [];
    const sairam = ids.filter((id) => !ativo(id));
    if (sairam.length > 0) {
      const nomes = nomesDe(sairam);
      return nomes.length === sairam.length ? saiuDoJogo(nomes) : SAIU_ALGUEM;
    }
    const nomes = nomesDe(ids);
    if (nomes.length > 0) return estaoOffline(nomes);
  }
  return RECUSA_GENERICA;
}

/** JOGAR SEM: a escalação sem os indisponíveis, se sobram 2 ou mais (CEN-22, D-71). */
function semQuem(
  retrato: RetratoJogo,
  nomesDe: (ids: readonly string[]) => string[],
): VistaMesa["jogar"]["semQuem"] {
  const bloqueio = retrato.bloqueioJogar;
  if (bloqueio?.codigo !== "escaladoIndisponivel") return null;
  const fora = bloqueio.ids ?? [];
  const ids = retrato.escalacao.filter((id) => !fora.includes(id));
  if (ids.length < 2) return null;
  return { ids, tecla: jogarSem(nomesDe(fora)) };
}

/** Sem tempo nenhum durante a rodada (D-73). */
function sinalNaRodada(
  rodada: RodadaVisivel,
  id: string,
  presenca: "online" | "offline",
): SinalEscalado {
  const resposta = rodada.respostas[id];
  if (resposta === undefined) return presenca === "offline" ? "offline" : "aguardando";
  return resposta.tipo === "tempo" ? "apertou" : resposta.tipo;
}

function resultadoDa(rodada: RodadaVisivel): VistaMesa["resultado"] {
  const r = rodada.resultado;
  if (r === null) return null;
  const nomes = r.vencedores.flatMap(
    (id) => r.ordem.find((i) => i.participacaoId === id)?.nome ?? [],
  );
  const base = { apoio: null, avatar: null, valor: null, ordem: r.ordem };
  switch (r.tipo) {
    case "vencedor": {
      const primeiro = r.ordem.find((i) => i.participacaoId === r.vencedores[0]);
      return {
        ...base,
        tipo: "vencedor",
        tom: "vitoria",
        titulo: venceu(primeiro?.nome ?? ""),
        avatar: primeiro?.avatar ?? null,
        valor: primeiro === undefined ? null : emSegundos(primeiro.ms),
      };
    }
    case "empate":
      return r.empate === "dividido"
        ? { ...base, tipo: "empate", tom: "vitoria", titulo: venceram(nomes) }
        : { ...base, tipo: "empate", tom: "empate", titulo: EMPATE, apoio: juntarNomes(nomes) };
    case "ninguem":
      return { ...base, tipo: "ninguem", tom: "semVencedor", titulo: NINGUEM_VENCEU };
    case "parada":
      return { ...base, tipo: "parada", tom: "parada", titulo: RODADA_PARADA, apoio: SEM_VENCEDOR };
  }
}
