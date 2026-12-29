/**
 * O relógio do servidor (S-09): monotônico, alinhado ao relógio de parede na partida do processo.
 * Um ajuste do relógio do sistema (NTP, fuso, mão) não estica nem encolhe prazo nenhum. A deriva
 * numa noite de festa é desprezível para o que vai ao banco.
 */
export function relogioMonotonico(p: { origem?: number; agora?: () => number } = {}): () => number {
  const origem = p.origem ?? performance.timeOrigin;
  const agora = p.agora ?? (() => performance.now());
  return () => origem + agora();
}
