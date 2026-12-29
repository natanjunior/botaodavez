import { FECHAMENTO, type Retrato, TOKEN_VALIDO } from "@bdv/domain";
import { type MemoriaJogo, resultadoValendo } from "../jogador/memoriaDaPagina.ts";

export type TelaTelao =
  | { tipo: "carregando" }
  | { tipo: "linkInvalido" }
  | { tipo: "erroPrograma" }
  | { tipo: "parado" }
  | { tipo: "rodada"; rodadaId: string }
  | { tipo: "revelacao"; rodadaId: string; comPausa: boolean }
  | { tipo: "parada"; rodadaId: string }
  | { tipo: "fim" };

const FECHAMENTOS_INVALIDOS: readonly number[] = [FECHAMENTO.naoExiste, FECHAMENTO.apagado];

/**
 * Qual módulo aparece no telão (spec §6.9). Função pura: só lê o retrato e a memória da página
 * (`memoriaDe(chaveDoTelao(codigo))`), como a `telaDoJogador`.
 */
export function telaDoTelao(e: {
  /** O fragmento da URL sem o "#". */
  segredo: string | null;
  retrato: Retrato | null;
  fechamento: number | null;
  memoria: MemoriaJogo;
}): TelaTelao {
  if (e.segredo === null || !TOKEN_VALIDO.test(e.segredo)) return { tipo: "linkInvalido" };
  if (e.fechamento !== null && FECHAMENTOS_INVALIDOS.includes(e.fechamento)) {
    return { tipo: "linkInvalido" };
  }
  // 4400 é erro do programa, não do link (O-12): recarregar resolve
  if (e.fechamento === FECHAMENTO.semOla) return { tipo: "erroPrograma" };
  const r = e.retrato;
  if (r === null) return { tipo: "carregando" };
  if (r.tipo === "fim") return { tipo: "fim" };
  // O telão só recebe `jogo` ou `fim`; qualquer outro é um link que o servidor não reconheceu.
  if (r.tipo !== "jogo") return { tipo: "linkInvalido" };
  const rodada = r.rodada;
  if (rodada === null) return { tipo: "parado" };
  const id = rodada.id;
  if (rodada.estado === "emAndamento") return { tipo: "rodada", rodadaId: id };
  // Fechada ou parada: fica na tela até a escalação mudar depois dela (CEN-44, CEN-47).
  if (!resultadoValendo(e.memoria, id, r.escalacao)) return { tipo: "parado" };
  if (rodada.estado === "parada") return { tipo: "parada", rodadaId: id };
  return { tipo: "revelacao", rodadaId: id, comPausa: e.memoria.revelar.get(id) ?? false };
}

export type EfeitoTelao = { tipo: "som"; som: "vitoria" } | { tipo: "confete" };

/** Só a virada ao vivo de empate pendente para dividido (a vitória da revelação é do useRevelacao). */
export function efeitosDoTelao(anterior: Retrato | null, novo: Retrato): EfeitoTelao[] {
  if (anterior?.tipo !== "jogo" || novo.tipo !== "jogo") return [];
  const antes = anterior.rodada;
  const agora = novo.rodada;
  if (
    agora !== null &&
    antes?.id === agora.id &&
    antes.resultado?.empate === "pendente" &&
    agora.resultado?.empate === "dividido"
  ) {
    return [{ tipo: "som", som: "vitoria" }, { tipo: "confete" }];
  }
  return [];
}
