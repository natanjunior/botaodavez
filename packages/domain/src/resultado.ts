import type { ItemOrdem, Resposta, ResultadoRodada } from "./tipos.ts";

/** Grupo na ordem: tempos, depois quem queimou, depois quem não apertou. */
function grupo(resposta: Resposta): number {
  switch (resposta.tipo) {
    case "tempo":
      return 0;
    case "queimou":
      return 1;
    case "naoApertou":
      return 2;
  }
}

function msDe(resposta: Resposta): number {
  return resposta.tipo === "tempo" ? resposta.ms : 0;
}

/**
 * Ordem: tempos crescentes, `queimou`, `naoApertou`; nos empates e dentro de cada grupo vale a
 * ordem de `escalados`. Escalado sem resposta (rodada parada) fica fora. Tempos iguais dividem a
 * posição e a próxima pula (`1, 1, 3`); sem tempo, a posição é `null` (RN-17, RN-23).
 */
export function calcularResultado(
  escalados: string[],
  respostas: Record<string, Resposta>,
): ResultadoRodada {
  const respondidos = escalados.flatMap((participacaoId) => {
    const resposta = respostas[participacaoId];
    return resposta === undefined ? [] : [{ participacaoId, resposta }];
  });
  // `sort` é estável: os iguais mantêm a ordem de `escalados`.
  respondidos.sort(
    (a, b) => grupo(a.resposta) - grupo(b.resposta) || msDe(a.resposta) - msDe(b.resposta),
  );

  const ordem: ItemOrdem[] = [];
  respondidos.forEach(({ participacaoId, resposta }, indice) => {
    const anterior = ordem[indice - 1];
    let posicao: number | null = null;
    if (resposta.tipo === "tempo")
      posicao =
        anterior?.resposta.tipo === "tempo" && anterior.resposta.ms === resposta.ms
          ? anterior.posicao
          : indice + 1;
    ordem.push({ participacaoId, resposta, posicao });
  });

  const vencedores = ordem.filter((i) => i.posicao === 1).map((i) => i.participacaoId);
  if (vencedores.length === 0) return { tipo: "ninguem", vencedores, ordem, empate: null };
  if (vencedores.length === 1) return { tipo: "vencedor", vencedores, ordem, empate: null };
  return { tipo: "empate", vencedores, ordem, empate: "pendente" };
}
