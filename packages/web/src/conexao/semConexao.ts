import { FECHAMENTO, NAO_RECONECTA } from "@bdv/domain";

/** Sem o primeiro retrato por esse tempo desde a montagem (ou do `reabrir`), a T11 aparece (D-87). */
export const PRAZO_SEM_RETRATO_MS = 10_000;

/**
 * Quanto uma tecla fica esperando a resposta antes de se oferecer de novo: a ENTRAR da `TelaEntrar`
 * e a TENTAR AGORA da T11, se a conexão não mudar.
 */
export const ESPERA_DA_RESPOSTA_MS = 5000;

export type MotivoSemConexao = "rede" | "limite";

/**
 * Por que a tela com jogo mostra a T11, ou `null` (spec E6 §6.6, D-87). Nesta ordem:
 *
 * 1. com retrato desta abertura, ou com o app desatualizado (`precisaAtualizar`, a tela ATUALIZE O
 *    APP): nunca;
 * 2. com a conexão fechada, ou o último fechamento sem volta (4404, 4410, 4400): nunca. Esses
 *    fecham sem retrato e quem decide a tela é o próprio fechamento (o formulário com "Não achamos
 *    esse jogo", o aviso de jogo apagado, o link inválido do telão);
 * 3. o último fechamento foi o 4429: o limite de tentativas da rede, na hora;
 * 4. offline, ou o prazo passou: a rede;
 * 5. senão, ainda carregando.
 */
export function motivoSemConexao(e: {
  temRetrato: boolean;
  precisaAtualizar: boolean;
  fechada: boolean;
  online: boolean;
  passouPrazo: boolean;
  ultimoFechamento: number | null;
}): MotivoSemConexao | null {
  if (e.temRetrato || e.precisaAtualizar) return null;
  if (e.fechada) return null;
  if (e.ultimoFechamento !== null && NAO_RECONECTA.includes(e.ultimoFechamento)) return null;
  if (e.ultimoFechamento === FECHAMENTO.limite) return "limite";
  if (!e.online || e.passouPrazo) return "rede";
  return null;
}
