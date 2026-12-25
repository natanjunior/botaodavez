import { comParticipacao, rodadaEmAndamento } from "./consultas.ts";
import { pararRodada } from "./rodada.ts";
import type { EstadoJogo, Evento } from "./tipos.ts";

/**
 * O estado carregado do banco não tem mais nenhum socket: todos ficam `offline` e a rodada em
 * andamento é parada. A presença não gera evento, porque não é transição (a fila gravaria uma
 * queda falsa), e `vistoPorUltimo` fica como estava.
 */
export function retomar(
  estado: EstadoJogo,
  agora: number,
): { estado: EstadoJogo; eventos: Evento[] } {
  const semSockets = Object.values(estado.participacoes)
    .filter((p) => p.presenca === "online")
    .reduce(
      (atual, p) => comParticipacao(atual, { ...p, presenca: "offline", presencaDesde: agora }),
      estado,
    );
  const rodada = rodadaEmAndamento(semSockets);
  return rodada === null
    ? { estado: semSockets, eventos: [] }
    : pararRodada(semSockets, rodada, agora);
}
