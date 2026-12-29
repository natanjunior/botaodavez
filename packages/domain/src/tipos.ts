import type { ConfigJogo } from "./config.ts";

export type Ator =
  | { tipo: "organizador" }
  | { tipo: "jogador"; participacaoId: string }
  | { tipo: "sistema" };

export type EstadoParticipacao = "pendente" | "ativo" | "recusado" | "saiu" | "removido";

export type EstadoPresenca = "online" | "offline";

/** Estilo e semente: na v2 só a semente era salva (lição 8 do 07). */
export type DadosAvatar = { estilo: string; semente: string };

export type Participacao = {
  /** Id público; o servidor gera um UUID. */
  id: string;
  /** Hash do token (08). Segredo do servidor: nunca vai num retrato. */
  identidade: string;
  nome: string;
  avatar: DadosAvatar;
  estado: EstadoParticipacao;
  presenca: EstadoPresenca;
  /** Instante da última mudança de presença. */
  presencaDesde: number;
  /** Instante do último `desconectou`; `null` enquanto nunca caiu. */
  vistoPorUltimo: number | null;
  /** Instante do `pedirEntrada`. */
  pedidoEm: number;
  /** Virou `ativo` alguma vez. */
  jaParticipou: boolean;
};

export type Resposta = { tipo: "tempo"; ms: number } | { tipo: "queimou" } | { tipo: "naoApertou" };

export type ItemOrdem = { participacaoId: string; resposta: Resposta; posicao: number | null };

export type ResultadoRodada = {
  tipo: "vencedor" | "empate" | "ninguem" | "parada";
  vencedores: string[];
  ordem: ItemOrdem[];
  empate: "pendente" | "dividido" | "ignorado" | "desempatado" | null;
};

/**
 * Quando a rodada chegou a um escalado (N15, S-05): `primeira` é o `iniciadaEm` (online no
 * início) ou o primeiro `conectou` depois dele, e nunca muda (o anti-trapaça); `ultima` é o
 * último `conectou` sem resposta (o prazo).
 */
export type Entrega = { primeira: number; ultima: number };

export type Rodada = {
  id: string;
  numero: number;
  escalados: string[];
  duracaoAmareloMs: number;
  iniciadaEm: number;
  respostas: Record<string, Resposta>;
  estado: "emAndamento" | "fechada" | "parada";
  fechadaEm: number | null;
  resultado: ResultadoRodada | null;
  desempateDe: string | null;
  /**
   * Por escalado, quando a rodada lhe foi entregue. Só na memória do cérebro (o banco não grava;
   * a rodada em andamento se perde no reinício, D-18): ausente vale `{}`.
   */
  entregas?: Record<string, Entrega>;
};

export type EstadoJogo = {
  codigo: string;
  nome: string;
  encerrado: boolean;
  participacoes: Record<string, Participacao>;
  escalacao: string[];
  /** Todas as rodadas, em ordem; a última é a atual. */
  rodadas: Rodada[];
  config: ConfigJogo;
};

export type Comando =
  // entrada
  | {
      tipo: "pedirEntrada";
      participacaoId: string;
      identidade: string;
      nome: string;
      avatar: DadosAvatar;
      organizador: boolean;
    }
  | { tipo: "aceitar"; participacaoId: string }
  | { tipo: "recusar"; participacaoId: string }
  | { tipo: "sair" }
  | { tipo: "tirarDoJogo"; participacaoId: string }
  | { tipo: "renomear"; nome: string; avatar: DadosAvatar }
  // rodada
  | { tipo: "escalar"; participacaoIds: string[] }
  | { tipo: "jogar"; rodadaId: string; sorteio: number }
  | { tipo: "parar" }
  | { tipo: "responder"; rodadaId: string; resposta: Resposta }
  | { tipo: "fecharSem"; participacaoId: string }
  // empate: o de `empatePendente` (o da última rodada ou, depois de um desempate sem resultado,
  // o da original); `rodadaId` é o da rodada nova
  | { tipo: "desempatar"; rodadaId: string; sorteio: number }
  | { tipo: "dividirEmpate" }
  // jogo
  | { tipo: "encerrar" }
  | { tipo: "renomearJogo"; nome: string }
  // presença, em nome do dono do socket
  /**
   * Contrato com o servidor (E3): depois de aplicar, recalcular `proximoPrazo` e reagendar o
   * `tique`. Na reconexão, mandar `desconectou` antes do novo `conectou` (a folga de quem volta
   * conta do `conectou`).
   */
  | { tipo: "conectou" }
  /**
   * Contrato com o servidor (E3): o domínio não conta conexões; com duas abas (B-09), o
   * `desconectou` de um socket antigo só vai quando não houver outro socket vivo. A queda tem de
   * ser percebida bem antes do prazo da rodada (D-25, CEN-38). Depois de aplicar, recalcular
   * `proximoPrazo`.
   */
  | { tipo: "desconectou" }
  // relógio, só para a trava da rodada
  | { tipo: "tique" };

export type TipoComando = Comando["tipo"];

export type Recusa = {
  codigo:
    | "semPermissao"
    | "jogoEncerrado"
    | "nomeInvalido"
    | "nomeEmUso"
    | "jaAtivo"
    | "jaPendente"
    | "participacaoInexistente"
    | "rodadaEmAndamento"
    | "semRodada"
    | "rodadaFechada"
    | "naoEscalado"
    | "respostaDuplicada"
    | "respostaInvalida"
    | "minimoDois"
    | "escaladoIndisponivel"
    | "semEmpate";
  ids?: string[];
};

/** O servidor grava e toca sons; nunca vai cru para o cliente. */
export type Evento =
  // entrada
  | { tipo: "entradaPedida"; participacaoId: string }
  | { tipo: "entradaAceita"; participacaoId: string }
  | { tipo: "entradaRecusada"; participacaoId: string }
  | { tipo: "jogadorSaiu"; participacaoId: string }
  | { tipo: "jogadorRemovido"; participacaoId: string }
  | { tipo: "jogadorRenomeado"; participacaoId: string; nome: string; avatar: DadosAvatar }
  // presença
  | {
      tipo: "presencaMudou";
      participacaoId: string;
      de: EstadoPresenca;
      para: EstadoPresenca;
      em: number;
    }
  // rodada
  | { tipo: "escalacaoMudou"; escalacao: string[]; novos: string[] }
  | {
      tipo: "rodadaComecou";
      rodadaId: string;
      numero: number;
      duracaoAmareloMs: number;
      escalados: string[];
      desempateDe: string | null;
    }
  | { tipo: "respostaRecebida"; rodadaId: string; participacaoId: string; resposta: Resposta }
  | { tipo: "rodadaFechada"; rodadaId: string; resultado: ResultadoRodada }
  | { tipo: "rodadaParada"; rodadaId: string }
  | { tipo: "empateDividido"; rodadaId: string }
  // jogo
  | { tipo: "jogoRenomeado"; nome: string }
  | { tipo: "jogoEncerrado" };

export type Saida =
  | { ok: true; estado: EstadoJogo; eventos: Evento[] }
  | { ok: false; recusa: Recusa };
