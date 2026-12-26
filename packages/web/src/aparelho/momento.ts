import type { Retrato } from "@bdv/domain";

/**
 * Quando recarregar a página não tira ninguém de nada (spec E6 §6.5, D-85): as regras de momento
 * do aviso de versão nova em cada tela, lidas só do último retrato.
 */

function emAndamento(r: Retrato | null): boolean {
  return r?.tipo === "jogo" && r.rodada?.estado === "emAndamento";
}

/**
 * Celular: livre na entrada, no aguardando, fora do jogo, no FIM, e na sala e no resultado só para
 * quem não está escalado. O escalado continua escalado entre as rodadas (JOGAR OUTRA VEZ usa a
 * mesma escalação) e pode estar offline justo no JOGAR, por isso nunca está livre no jogo.
 */
export function livreNoCelular(r: Retrato | null): boolean {
  if (r?.tipo !== "jogo") return true;
  if (emAndamento(r)) return false;
  return r.eu === null || !r.escalacao.includes(r.eu);
}

/** Mesa: só a rodada em andamento ocupa. */
export function livreNaMesa(r: Retrato | null): boolean {
  return !emAndamento(r);
}

/** Telão: a rodada em andamento e a pausa da revelação ("E O VENCEDOR É…") ocupam. */
export function livreNoTelao(r: Retrato | null, revelando: boolean): boolean {
  return !emAndamento(r) && !revelando;
}

/** Nenhuma rodada em andamento: o "Atualize o app" pode aparecer (nunca durante a rodada). */
export function semRodada(r: Retrato | null): boolean {
  return !emAndamento(r);
}
