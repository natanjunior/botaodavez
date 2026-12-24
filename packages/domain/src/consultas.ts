import type { Comando, EstadoJogo, Participacao, Recusa, Rodada, Saida } from "./tipos.ts";

/**
 * Consultas e utilidades internas sem dependências de outros módulos do domínio: quebram os
 * ciclos de import entre `jogo`, `entrada`, `presenca`, `rodada`, `placar` e `projecao`.
 */

/**
 * O aleatório vem do servidor; fora de [0,1) é erro dele, e o valor quebraria RN-02 ou RN-13
 * sem aviso.
 */
export function exigirSorteio(valor: number, origem: string): number {
  if (!(valor >= 0 && valor < 1)) throw new Error(`${origem} fora de [0,1): ${valor}.`);
  return valor;
}

export type DoTipo<T extends Comando["tipo"]> = Extract<Comando, { tipo: T }>;

export function recusa(codigo: Recusa["codigo"]): Saida {
  return { ok: false, recusa: { codigo } };
}

/** A última rodada: em andamento ou o último resultado (CEN-44). */
export function ultimaRodada(estado: EstadoJogo): Rodada | null {
  return estado.rodadas[estado.rodadas.length - 1] ?? null;
}

export function rodadaEmAndamento(estado: EstadoJogo): Rodada | null {
  const rodada = ultimaRodada(estado);
  return rodada?.estado === "emAndamento" ? rodada : null;
}

/**
 * A participação mais recente da identidade: a de maior `pedidoEm`; no empate, a inserida
 * por último (os ids são UUIDs, então `participacoes` guarda a ordem de inserção).
 */
export function participacaoAtual(estado: EstadoJogo, identidade: string): Participacao | null {
  let atual: Participacao | null = null;
  for (const p of Object.values(estado.participacoes)) {
    if (p.identidade !== identidade) continue;
    if (atual === null || p.pedidoEm >= atual.pedidoEm) atual = p;
  }
  return atual;
}

/** Grava a participação de mesmo id. */
export function comParticipacao(estado: EstadoJogo, p: Participacao): EstadoJogo {
  return { ...estado, participacoes: { ...estado.participacoes, [p.id]: p } };
}

/** Troca a rodada de mesmo id. */
export function comRodada(estado: EstadoJogo, rodada: Rodada): EstadoJogo {
  return { ...estado, rodadas: estado.rodadas.map((r) => (r.id === rodada.id ? rodada : r)) };
}
