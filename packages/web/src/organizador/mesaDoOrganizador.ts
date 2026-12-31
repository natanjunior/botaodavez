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
  aguardandoOffline,
  aguardandoVolta,
  CONSEQUENCIA_EMPATE,
  continuamEmpatados,
  DESEMPATAR,
  DESEMPATE,
  DIVIDIR_DOIS,
  dividirN,
  ESCALE_DOIS,
  escalacaoOffline,
  estaoOffline,
  fecharSem,
  JOGAR,
  JOGAR_OUTRA_VEZ,
  jogarSem,
  PARAR,
  RECUSA_GENERICA,
  SAIU_ALGUEM,
  SEM_CONEXAO,
  SEM_VENCEDOR,
  saiuDoJogo,
  TROCAR_JOGADORES,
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
export type AcaoFileira =
  | "jogar"
  | "jogarSem"
  | "parar"
  | "fecharSem"
  | "jogarOutraVez"
  | "trocarJogadores"
  | "desempatar"
  | "dividir";
export type TeclaDaFileira = {
  acao: AcaoFileira;
  texto: string;
  cor: "laranja" | "preta" | "cinzaClara";
  trava: Trava;
  /** O atalho que vale agora para esta tecla (D-75, O-05); null sem atalho. */
  atalho: "espaco" | "esc" | null;
  /** JOGAR SEM: a escalação nova; FECHAR SEM: quem fica de fora. */
  ids?: string[];
};
/**
 * A fileira da RODADA (R1 §7.5): duas casas iguais. A ação principal do momento fica na casa 1;
 * na rodada em andamento, PARAR fica fixo na casa 2 com a casa 1 vazia e reservada. O resto
 * desce para a segunda linha da mesma grade.
 */
export type Fileira = {
  casa1: TeclaDaFileira | null;
  casa2: TeclaDaFileira | null;
  segunda: TeclaDaFileira[];
};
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
    /** `pode && empate === null` (D-75). */
    atalho: boolean;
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
  fileira: Fileira;
  /** O motivo da trava, embaixo da fileira (em `--erro`, com o ícone de alerta); null sem trava. */
  apoio: string | null;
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
    atalho: fase !== "emAndamento" && trava.pode && empate === null,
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

  const vista: Omit<VistaMesa, "fileira" | "apoio"> = {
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
  const fileira = fileiraDa(vista);
  return { ...vista, fileira, apoio: apoioDa(vista, retrato, nomesDe) };
}

/** A tabela da spec §7.5: que tecla vai em cada casa em cada momento. */
function fileiraDa(v: Omit<VistaMesa, "fileira" | "apoio">): Fileira {
  const { fase, jogar, parar, empate } = v;
  const semConexaoTrava: Trava =
    v.semConexao === null ? LIVRE : { pode: false, motivo: v.semConexao };
  if (fase === "emAndamento") {
    const [primeiro, ...outros] = v.aguardando;
    const fechar = (a: { id: string; tecla: string }): TeclaDaFileira => ({
      acao: "fecharSem",
      texto: a.tecla,
      cor: "laranja",
      trava: semConexaoTrava,
      atalho: null,
      ids: [a.id],
    });
    return {
      casa1: primeiro === undefined ? null : fechar(primeiro),
      casa2: {
        acao: "parar",
        texto: PARAR,
        cor: "preta",
        trava: { pode: parar.pode, motivo: parar.motivo },
        atalho: parar.pode ? "esc" : null,
      },
      segunda: outros.map((a) => ({ ...fechar(a), cor: "preta" })),
    };
  }
  const travaJogar: Trava = { pode: jogar.pode, motivo: jogar.motivo };
  const teclaJogar = (cor: TeclaDaFileira["cor"], atalho: boolean): TeclaDaFileira => ({
    acao: jogar.outraVez ? "jogarOutraVez" : "jogar",
    texto: jogar.outraVez ? JOGAR_OUTRA_VEZ : JOGAR,
    cor,
    trava: travaJogar,
    atalho: atalho && jogar.atalho ? "espaco" : null,
  });
  const trocar: TeclaDaFileira | null = jogar.outraVez
    ? {
        acao: "trocarJogadores",
        texto: TROCAR_JOGADORES,
        cor: "cinzaClara",
        trava: semConexaoTrava,
        atalho: null,
      }
    : null;
  if (empate !== null) {
    return {
      casa1: {
        acao: "desempatar",
        texto: DESEMPATAR,
        cor: "laranja",
        trava: empate.desempatar,
        atalho: null,
      },
      casa2: {
        acao: "dividir",
        texto: empate.dividir,
        cor: "preta",
        trava: semConexaoTrava,
        atalho: null,
      },
      segunda: [teclaJogar("preta", false), ...(trocar === null ? [] : [trocar])],
    };
  }
  if (jogar.semQuem !== null && !jogar.pode) {
    return {
      casa1: {
        acao: "jogarSem",
        texto: jogar.semQuem.tecla,
        cor: "laranja",
        trava: semConexaoTrava,
        atalho: null,
        ids: jogar.semQuem.ids,
      },
      casa2: teclaJogar("preta", false),
      segunda: trocar === null ? [] : [trocar],
    };
  }
  return { casa1: teclaJogar("laranja", true), casa2: trocar, segunda: [] };
}

/**
 * O apoio embaixo da fileira: o motivo de a tecla principal estar travada. Com menos de 2 online
 * na escalação, quem está offline e o que fazer (O-01); sem conexão, o motivo de todas.
 */
function apoioDa(
  v: Omit<VistaMesa, "fileira" | "apoio">,
  retrato: RetratoJogo,
  nomesDe: (ids: readonly string[]) => string[],
): string | null {
  if (v.semConexao !== null) return v.semConexao;
  if (v.fase === "emAndamento") {
    const [primeiro] = v.aguardando;
    if (primeiro === undefined) return null;
    const offline = v.escalados.some((x) => x.id === primeiro.id && x.sinal === "offline");
    return offline ? aguardandoOffline(primeiro.nome) : aguardandoVolta(primeiro.nome);
  }
  if (v.empate !== null && !v.empate.desempatar.pode) return v.empate.desempatar.motivo;
  if (v.jogar.pode) return null;
  const bloqueio = retrato.bloqueioJogar;
  if (bloqueio?.codigo === "escaladoIndisponivel" && v.jogar.semQuem === null) {
    const ids = bloqueio.ids ?? [];
    const ativos = ids.filter((id) => retrato.jogadores.some((j) => j.participacaoId === id));
    const nomes = nomesDe(ativos);
    // Quem saiu do jogo não volta: aí vale o motivo de sempre ("Pedro saiu do jogo").
    if (ativos.length === ids.length && nomes.length > 0) return escalacaoOffline(nomes);
  }
  return v.jogar.motivo;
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
