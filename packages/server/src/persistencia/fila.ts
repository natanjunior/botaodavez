import type { EstadoJogo, Evento } from "@bdv/domain";
import type { Dependencias, Gravador } from "../cerebro/tipos.ts";
import { BancoIndisponivel, type Repositorio } from "./repositorio.ts";

/** Acima disto de eventos pendentes, a situação passa a `falhou` (o estado não se perde). */
export const LIMITE_FILA = 500;
/** Erro que não é de conexão: tentativas antes de desistir. */
export const TENTATIVAS_OUTROS_ERROS = 5;

const ESPERA_INICIAL_MS = 500;
const ESPERA_MAXIMA_MS = 8000;

/** 500 → 1000 → 2000 → 4000 → 8000 ms, e fica em 8000. `erros` conta a partir de 1. */
export function esperaDe(erros: number): number {
  return Math.min(ESPERA_INICIAL_MS * 2 ** (erros - 1), ESPERA_MAXIMA_MS);
}

type Situacao = ReturnType<Gravador["situacao"]>;

/**
 * A fila de gravação de um jogo (spec §6.2, §6.7). Grava contra o **último gravado**, e não par a
 * par: se uma gravação falha, a próxima leva a diferença inteira desde o que o banco já tem, e as
 * mudanças acumuladas na queda saem numa gravação só (a participação nova antes da resposta dela).
 */
export function criarFila(p: {
  repositorio: Repositorio;
  deps: Dependencias;
  estadoGravado: EstadoJogo;
  limite: number;
  aoMudar(): void;
}): Gravador {
  const { repositorio, deps, limite } = p;
  let ultimoGravado = p.estadoGravado;
  let atual = p.estadoGravado;
  let eventosPendentes: Evento[] = [];
  let agoraAtual = deps.agora();
  /** Gravação em curso ou esperando a próxima tentativa (ou a fila desistiu). */
  let emCurso = false;
  /** Erros seguidos desde o último sucesso (dão a espera). */
  let erros = 0;
  /** Erros seguidos que não são de conexão. */
  let outrosErros = 0;
  /** Esgotou as tentativas de um erro que não é de conexão: para de tentar. */
  let desistiu = false;
  let ultimaSituacao: Situacao = "ok";

  function situacao(): Situacao {
    if (desistiu || eventosPendentes.length > limite) return "falhou";
    return erros > 0 ? "atrasada" : "ok";
  }

  function avisarSeMudou(): void {
    const agora = situacao();
    if (agora === ultimaSituacao) return;
    ultimaSituacao = agora;
    p.aoMudar();
  }

  function temPendencia(): boolean {
    return atual !== ultimoGravado || eventosPendentes.length > 0;
  }

  async function gravar(): Promise<void> {
    // Instantâneo deste momento: o que chegar durante o `await` fica para a próxima volta.
    const instantaneo = atual;
    const eventos = eventosPendentes.slice();
    try {
      await repositorio.gravar(ultimoGravado, instantaneo, eventos, agoraAtual);
    } catch (e) {
      falhou(e);
      return;
    }
    ultimoGravado = instantaneo;
    eventosPendentes = eventosPendentes.slice(eventos.length);
    erros = 0;
    outrosErros = 0;
    if (temPendencia()) void gravar();
    else emCurso = false;
    avisarSeMudou();
  }

  function falhou(e: unknown): void {
    erros += 1;
    if (!(e instanceof BancoIndisponivel)) {
      outrosErros += 1;
      if (outrosErros >= TENTATIVAS_OUTROS_ERROS) {
        // Só a mensagem: o erro pode carregar o comando SQL com dados do jogo.
        deps.log.erro("gravação desistiu", {
          codigo: atual.codigo,
          erro: e instanceof Error ? e.message : String(e),
        });
        desistiu = true;
        avisarSeMudou();
        return;
      }
    }
    if (erros === 1) deps.log.aviso("gravação atrasada", { codigo: atual.codigo });
    deps.agendar(() => void gravar(), esperaDe(erros));
    avisarSeMudou();
  }

  return {
    enfileirar(_anterior, novo, eventos, agora) {
      atual = novo;
      agoraAtual = agora;
      eventosPendentes.push(...eventos);
      // Depois de desistir, `emCurso` fica `true` de propósito: nada recomeça sozinho.
      if (!emCurso && temPendencia()) {
        emCurso = true;
        void gravar();
      }
      avisarSeMudou();
    },
    situacao,
    vazia: () => !emCurso && !temPendencia(),
  };
}
