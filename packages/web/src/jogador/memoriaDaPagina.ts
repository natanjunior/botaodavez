import type { Resposta, Retrato } from "@bdv/domain";
import type { MetaMensagem } from "../conexao/conexao.ts";
import { type Efeito, efeitosDaMudanca } from "./efeitos.ts";

export type RespostaLocal = {
  resposta: Resposta;
  confirmada: boolean;
  enviadaNaConexao: number | null;
};

/**
 * O pouco que a página lembra de um jogo (spec §6.5). Vive enquanto o documento vive: sobrevive a
 * remontagens da `TelaJogo` e some ao recarregar. Nunca vai para o `localStorage`.
 */
export type MemoriaJogo = {
  /** Algum retrato `jogo` deste código já chegou desde a carga do documento. */
  viuJogo: boolean;
  /** Rodadas que já estavam em andamento no primeiro retrato `jogo` (página recém-aberta, D-65). */
  foraDesta: Set<string>;
  /** rodadaId → número da conexão **mais recente** em que a página a viu em andamento. */
  vistasEmAndamento: Map<string, number>;
  /** rodadaId → `meta.chegada` do primeiro retrato em que a página viu essa rodada em andamento. */
  chegadaDaRodada: Map<string, number>;
  /** rodadaId → `Date.now()` do primeiro retrato em andamento; a mesa conta a trava daí (RN-20). */
  vistaEm: Map<string, number>;
  respostas: Map<string, RespostaLocal>;
  /** rodadaId → carimbo (performance.now) do primeiro quadro verde: remontar não pinta um verde novo (D-60). */
  inicioVerde: Map<string, number>;
  /** rodadaId → escalação do primeiro retrato em que a página viu essa rodada fechada ou parada. */
  escalacaoDoResultado: Map<string, string[]>;
  /** Rodadas cujo resultado já não vale: a escalação mudou depois dele (CEN-44), mesmo se voltar a ser igual. */
  resultadoVencido: Set<string>;
  /** rodadaId → instante (performance.now) em que a pausa da revelação começou; sobrevive à remontagem do motor da revelação. */
  inicioRevelacao: Map<string, number>;
  /** rodadaId → se a revelação com pausa vale (D-57); decidido na primeira vez que a viu fechada. */
  revelar: Map<string, boolean>;
  /** Revelações já feitas (som e confete uma vez só). */
  reveladas: Set<string>;
  /** Rodada durante a qual eu entrei na escalação (D-67). */
  escaladoDurante: string | null;
  ultimoRetrato: Retrato | null;
};

const memorias = new Map<string, MemoriaJogo>();

function memoriaNova(): MemoriaJogo {
  return {
    viuJogo: false,
    foraDesta: new Set(),
    vistasEmAndamento: new Map(),
    chegadaDaRodada: new Map(),
    vistaEm: new Map(),
    respostas: new Map(),
    inicioVerde: new Map(),
    escalacaoDoResultado: new Map(),
    resultadoVencido: new Set(),
    inicioRevelacao: new Map(),
    revelar: new Map(),
    reveladas: new Set(),
    escaladoDurante: null,
    ultimoRetrato: null,
  };
}

export function memoriaDe(codigo: string): MemoriaJogo {
  let m = memorias.get(codigo);
  if (m === undefined) {
    m = memoriaNova();
    memorias.set(codigo, m);
  }
  return m;
}

/** A chave da memória da mesa; a do jogador continua sendo o código puro. */
export function chaveDaMesa(codigo: string): string {
  return `mesa:${codigo}`;
}

/** A chave da memória do telão. */
export function chaveDoTelao(codigo: string): string {
  return `telao:${codigo}`;
}

/** Só para os testes. */
export function esquecerMemorias(): void {
  memorias.clear();
}

/** As duas escalações têm os mesmos ids, na mesma ordem. */
export function mesmaEscalacao(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/**
 * O resultado dessa rodada ainda vale na mesa e no telão: a página o viu e a escalação não mudou
 * depois dele (CEN-44). Ao contrário do jogador, não exige ter visto a rodada em andamento:
 * recarregar mostra de novo o último resultado (F6, CEN-42).
 */
export function resultadoValendo(
  m: MemoriaJogo,
  rodadaId: string,
  escalacao: readonly string[],
): boolean {
  if (m.resultadoVencido.has(rodadaId)) return false;
  const doResultado = m.escalacaoDoResultado.get(rodadaId);
  return doResultado !== undefined && mesmaEscalacao(doResultado, escalacao);
}

/**
 * TROCAR JOGADORES da mesa (N10): o resultado dessa rodada sai da tela sem mudar a escalação. É o
 * mesmo "vencido" da D-81, de vez: o resultado não volta nesta página (recarregar o traz, O-06).
 */
export function dispensarResultado(m: MemoriaJogo, rodadaId: string): void {
  m.resultadoVencido.add(rodadaId);
}

/** Atualiza a memória com o retrato novo e devolve os efeitos da mudança. Idempotente para o mesmo objeto. */
export function registrarRetrato(m: MemoriaJogo, r: Retrato, meta: MetaMensagem): Efeito[] {
  if (r === m.ultimoRetrato) return [];
  if (r.tipo !== "jogo") {
    m.ultimoRetrato = r;
    return [];
  }
  const efeitos = efeitosDaMudanca(m.ultimoRetrato, r, m);
  const rodada = r.rodada;
  if (rodada !== null) {
    const id = rodada.id;
    if (rodada.estado === "emAndamento") {
      if (!m.viuJogo) m.foraDesta.add(id);
      if (!m.chegadaDaRodada.has(id)) m.chegadaDaRodada.set(id, meta.chegada);
      if (!m.vistaEm.has(id)) m.vistaEm.set(id, Date.now());
      m.vistasEmAndamento.set(id, meta.conexao);
    } else {
      const escalacao = m.escalacaoDoResultado.get(id);
      if (escalacao === undefined) {
        m.escalacaoDoResultado.set(id, [...r.escalacao]);
        m.revelar.set(id, m.vistasEmAndamento.get(id) === meta.conexao);
      } else if (!mesmaEscalacao(escalacao, r.escalacao)) {
        m.resultadoVencido.add(id);
      }
    }
  }
  m.viuJogo = true;
  m.ultimoRetrato = r;
  return efeitos;
}
