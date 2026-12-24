import { duracaoAmarelo } from "./config.ts";
import { rodadaEmAndamento, ultimaRodada } from "./jogo.ts";
import type { Comando, EstadoJogo, Recusa, Rodada, Saida } from "./tipos.ts";

type DoTipo<T extends Comando["tipo"]> = Extract<Comando, { tipo: T }>;

/** Os ids que não estão `ativo` e `online`. Tela apagada já chega como `offline`. */
export function indisponiveis(estado: EstadoJogo, ids: string[] = estado.escalacao): string[] {
  return ids.filter((id) => {
    const p = estado.participacoes[id];
    return p?.estado !== "ativo" || p.presenca !== "online";
  });
}

/** O que trava o "Jogar" (RN-11); a mesa usa a mesma regra para travar a tecla. */
export function bloqueioJogar(estado: EstadoJogo, ids: string[] = estado.escalacao): Recusa | null {
  if (rodadaEmAndamento(estado) !== null) return { codigo: "rodadaEmAndamento" };
  if (ids.length < 2) return { codigo: "minimoDois" };
  const fora = indisponiveis(estado, ids);
  if (fora.length > 0) return { codigo: "escaladoIndisponivel", ids: fora };
  return null;
}

/** Vale para a próxima rodada; aceita quem está offline, porque quem trava é o "Jogar". */
export function escalar(estado: EstadoJogo, comando: DoTipo<"escalar">): Saida {
  const escalacao = [...new Set(comando.participacaoIds)];
  const invalidos = escalacao.filter((id) => estado.participacoes[id]?.estado !== "ativo");
  if (invalidos.length > 0)
    return { ok: false, recusa: { codigo: "participacaoInexistente", ids: invalidos } };
  const novos = escalacao.filter((id) => !estado.escalacao.includes(id));
  return {
    ok: true,
    estado: { ...estado, escalacao },
    eventos: [{ tipo: "escalacaoMudou", escalacao, novos }],
  };
}

export function jogar(estado: EstadoJogo, comando: DoTipo<"jogar">, agora: number): Saida {
  const bloqueio = bloqueioJogar(estado);
  if (bloqueio !== null) return { ok: false, recusa: bloqueio };
  // Mensagem repetida (B-06).
  if (estado.rodadas.some((r) => r.id === comando.rodadaId))
    return { ok: false, recusa: { codigo: "rodadaFechada" } };
  const rodada: Rodada = {
    id: comando.rodadaId,
    numero: estado.rodadas.length + 1,
    escalados: [...estado.escalacao],
    duracaoAmareloMs: duracaoAmarelo(comando.sorteio, estado.config),
    iniciadaEm: agora,
    respostas: {},
    estado: "emAndamento",
    fechadaEm: null,
    resultado: null,
    desempateDe: null,
  };
  return {
    ok: true,
    estado: { ...estado, rodadas: [...ignorarEmpatePendente(estado), rodada] },
    eventos: [
      {
        tipo: "rodadaComecou",
        rodadaId: rodada.id,
        numero: rodada.numero,
        duracaoAmareloMs: rodada.duracaoAmareloMs,
        escalados: rodada.escalados,
        desempateDe: rodada.desempateDe,
      },
    ],
  };
}

/** Jogar de novo sem resolver o empate: ninguém vence a rodada anterior. */
function ignorarEmpatePendente(estado: EstadoJogo): Rodada[] {
  const ultima = ultimaRodada(estado);
  if (ultima?.resultado?.empate !== "pendente") return estado.rodadas;
  const resolvida: Rodada = { ...ultima, resultado: { ...ultima.resultado, empate: "ignorado" } };
  return [...estado.rodadas.slice(0, -1), resolvida];
}
