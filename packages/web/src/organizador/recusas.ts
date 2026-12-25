import type { Recusa } from "@bdv/domain";

export type DestinoRecusa = "silenciosa" | "nomeInvalido" | "generica";

/**
 * Recusas de toque duplo ou corrida: o retrato já mostra o estado certo, ou a trava da tecla
 * explica (spec §6.4). Ficam mudas.
 */
const SILENCIOSAS: ReadonlySet<Recusa["codigo"]> = new Set<Recusa["codigo"]>([
  "participacaoInexistente",
  "semRodada",
  "respostaDuplicada",
  "semEmpate",
  "rodadaEmAndamento",
  "rodadaFechada",
  "minimoDois",
  "escaladoIndisponivel",
  "jogoEncerrado",
]);

/** Para onde vai a recusa de um comando da mesa: nada, o campo de renomear, ou o aviso genérico. */
export function destinoDaRecusa(codigo: Recusa["codigo"]): DestinoRecusa {
  if (codigo === "nomeInvalido") return "nomeInvalido";
  return SILENCIOSAS.has(codigo) ? "silenciosa" : "generica";
}
