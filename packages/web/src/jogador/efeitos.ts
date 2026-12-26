import type { Retrato } from "@bdv/domain";
import type { Som } from "../aparelho/sons.ts";
import type { MemoriaJogo } from "./memoriaDaPagina.ts";

export type Efeito = { tipo: "som"; som: Som } | { tipo: "confete" };

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

function emAndamento(r: RetratoJogo, id: string): boolean {
  return r.rodada?.id === id && r.rodada.estado === "emAndamento";
}

/**
 * Os sons e o confete que a mudança de `anterior` para `novo` pede (spec §6.9). Só mudanças vistas
 * ao vivo: sem retrato anterior (a carga da página), nada toca. Pode marcar `m.escaladoDurante`.
 * O `ganhou` da revelação com vencedor não sai daqui: é do `ModuloResultado`, depois da pausa.
 */
export function efeitosDaMudanca(
  anterior: Retrato | null,
  novo: Retrato,
  m: MemoriaJogo,
): Efeito[] {
  if (anterior?.tipo !== "jogo" || novo.tipo !== "jogo") return [];
  const eu = novo.eu;
  if (eu === null || anterior.eu !== eu) return [];
  const efeitos: Efeito[] = [];
  const rodada = novo.rodada;

  // Escalado (CEN-21), ou escalado durante a rodada, que espera o fim dela (D-67).
  if (!anterior.escalacao.includes(eu) && novo.escalacao.includes(eu)) {
    if (rodada?.estado !== "emAndamento") efeitos.push({ tipo: "som", som: "escalado" });
    else if (!rodada.escalados.includes(eu)) m.escaladoDurante = rodada.id;
  }
  const durante = m.escaladoDurante;
  if (durante !== null && emAndamento(anterior, durante) && !emAndamento(novo, durante)) {
    // o fim dela se perdeu e já há outra rodada: o som não toca no amarelo dela, nem depois
    if (rodada?.estado === "emAndamento") m.escaladoDurante = null;
    else if (novo.escalacao.includes(eu)) efeitos.push({ tipo: "som", som: "escalado" });
  }

  // Empate dividido visto ao vivo (D-66).
  const antes = anterior.rodada;
  if (
    rodada !== null &&
    antes?.id === rodada.id &&
    antes.resultado?.empate === "pendente" &&
    rodada.resultado?.empate === "dividido"
  ) {
    efeitos.push({ tipo: "confete" });
    if (rodada.resultado.vencedores.includes(eu)) efeitos.push({ tipo: "som", som: "ganhou" });
  }
  return efeitos;
}
