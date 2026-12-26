import { participacaoAtual } from "./consultas.ts";
import type { DadosAvatar, EstadoJogo, Rodada } from "./tipos.ts";

export type ItemPlacar = {
  participacaoId: string;
  nome: string;
  avatar: DadosAvatar;
  vitorias: number;
  melhorMs: number | null;
};

/** Empate só dá vitória quando é dividido; o desempatado é decidido na rodada seguinte. */
function venceram(rodada: Rodada): string[] {
  const resultado = rodada.resultado;
  if (resultado?.tipo === "vencedor" || resultado?.empate === "dividido")
    return resultado.vencedores;
  return [];
}

/**
 * Uma linha por identidade cuja participação mais recente está `ativo` (RN-66, D-49), somando
 * o que todas as participações dela fizeram em rodadas `fechada`. A linha não leva a
 * `identidade`, que é segredo.
 */
export function placar(estado: EstadoJogo): ItemPlacar[] {
  const identidadeDe = (id: string): string | undefined => estado.participacoes[id]?.identidade;
  const vitorias = new Map<string, number>();
  const melhores = new Map<string, number>();
  for (const rodada of estado.rodadas) {
    if (rodada.estado !== "fechada") continue;
    for (const id of venceram(rodada)) {
      const identidade = identidadeDe(id);
      if (identidade === undefined) continue;
      vitorias.set(identidade, (vitorias.get(identidade) ?? 0) + 1);
    }
    for (const [id, resposta] of Object.entries(rodada.respostas)) {
      if (resposta.tipo !== "tempo") continue;
      const identidade = identidadeDe(id);
      if (identidade === undefined) continue;
      melhores.set(identidade, Math.min(resposta.ms, melhores.get(identidade) ?? resposta.ms));
    }
  }

  const identidades = new Set(Object.values(estado.participacoes).map((p) => p.identidade));
  const linhas = [...identidades].flatMap((identidade): ItemPlacar[] => {
    const p = participacaoAtual(estado, identidade);
    if (p?.estado !== "ativo") return [];
    return [
      {
        participacaoId: p.id,
        nome: p.nome,
        avatar: p.avatar,
        vitorias: vitorias.get(identidade) ?? 0,
        melhorMs: melhores.get(identidade) ?? null,
      },
    ];
  });
  return linhas.sort(
    (a, b) =>
      b.vitorias - a.vitorias ||
      compararTempos(a.melhorMs, b.melhorMs) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

/**
 * A posição de cada linha de um placar já ordenado, em classificação de competição (D-91):
 * mesmas vitórias e mesmo melhor tempo dividem a posição ("1º, 1º, 3º").
 */
export function posicoesDoPlacar(
  itens: readonly { vitorias: number; melhorMs: number | null }[],
): number[] {
  const posicoes: number[] = [];
  for (const [i, item] of itens.entries()) {
    const anterior = itens[i - 1];
    const empatou = anterior?.vitorias === item.vitorias && anterior.melhorMs === item.melhorMs;
    posicoes.push(empatou ? (posicoes[i - 1] ?? i + 1) : i + 1);
  }
  return posicoes;
}

/** Crescente, com quem não tem tempo por último. */
function compararTempos(a: number | null, b: number | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return a - b;
}
