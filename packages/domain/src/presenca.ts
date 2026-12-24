import { comParticipacao } from "./consultas.ts";
import type { EstadoJogo, EstadoPresenca, Saida } from "./tipos.ts";

/**
 * `conectou` e `desconectou` valem na hora, sem prazos (D-48): quem percebe a queda é o
 * transporte. Repetir o mesmo estado não muda nada nem gera evento.
 */
export function mudarPresenca(
  estado: EstadoJogo,
  participacaoId: string,
  para: EstadoPresenca,
  agora: number,
): Saida {
  const p = estado.participacoes[participacaoId];
  if (p === undefined) throw new Error(`Participação ${participacaoId} não existe.`);
  const de = p.presenca;
  if (de === para) return { ok: true, estado, eventos: [] };
  return {
    ok: true,
    estado: comParticipacao(estado, {
      ...p,
      presenca: para,
      presencaDesde: agora,
      vistoPorUltimo: para === "offline" ? agora : p.vistoPorUltimo,
    }),
    eventos: [{ tipo: "presencaMudou", participacaoId, de, para, em: agora }],
  };
}
