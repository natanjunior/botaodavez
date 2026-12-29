import { retomar, rodadaEmAndamento } from "@bdv/domain";
import { type Cerebro, criarCerebro } from "./cerebro/cerebro.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import { criarFila, type Fila, LIMITE_FILA } from "./persistencia/fila.ts";
import { BancoIndisponivel, type Repositorio } from "./persistencia/repositorio.ts";

/** A varredura que descarrega os jogos ociosos roda a cada minuto. */
export const VARREDURA_MS = 60_000;
/** Padrão do `ociosoMs`: 10 min sem uso. */
export const OCIOSO_MS = 600_000;
/** De quanto em quanto o `aguardarFilas` confere as filas. */
const ESPERA_FILAS_MS = 50;
/** Até quando o `pararRodada` espera a fila gravar a rodada parada. */
const PRAZO_PARAR_RODADA_MS = 5000;

export type Salao = {
  /**
   * null = não existe ou apagado. Lança BancoIndisponivel se o banco não responde e, depois do
   * `parar`, para o jogo que ainda teria de carregar (o já carregado segue sendo devolvido, com o
   * cérebro desligado). `liberar` desfaz a reserva.
   */
  obter(codigo: string): Promise<{
    cerebro: Cerebro;
    organizadorId: string;
    segredoTelao: string;
    liberar(): void;
  } | null>;
  /**
   * Espera as filas dos jogos vivos esvaziarem, até o prazo. Estourado o prazo, registra no log
   * (`filasPendentes`) cada jogo que ficou com gravação por fazer: o que se perde não some calado.
   */
  aguardarFilas(prazoMs: number): Promise<void>;
  /**
   * Para a rodada em andamento do jogo vivo (o mesmo comando `parar` da mesa) e espera a fila
   * gravá-la; sem jogo vivo ou sem rodada, não faz nada. O apagar chama antes de marcar.
   */
  pararRodada(codigo: string): Promise<void>;
  /** Só se já estiver carregado (usado pela API ao apagar e trocar o telão). */
  vivo(codigo: string): Cerebro | null;
  esquecer(codigo: string): void; // desliga e remove (apagar)
  trocarSegredo(codigo: string, segredo: string): void;
  /**
   * Cancela a varredura e as novas tentativas de todas as filas e desliga os cérebros (nenhum
   * `tique` roda depois); nada mais é agendado.
   */
  parar(): void;
  /** Quantas filas de jogos esquecidos ainda gravam (para testes e diagnóstico). */
  filasSoltas(): number;
};

type Jogo = {
  cerebro: Cerebro;
  fila: Fila;
  organizadorId: string;
  segredoTelao: string;
  reservas: number;
  /** O último `obter`/`liberar` ou a última varredura em que o jogo ainda não estava ocioso. */
  ultimoUso: number;
};

/**
 * Os jogos carregados, um cérebro por código. A carga é compartilhada: duas chamadas simultâneas
 * esperam a mesma promessa, e uma carga que falhou (ou deu `null`) sai do mapa para a próxima
 * tentar de novo. Cada `obter` reserva o jogo até o `liberar`, e a varredura só descarrega quem
 * não tem reserva, está ocioso e não é usado há `ociosoMs`.
 */
export function criarSalao(p: {
  repositorio: Repositorio;
  deps: Dependencias;
  ociosoMs: number;
}): Salao {
  const { repositorio, deps, ociosoMs } = p;
  const cargas = new Map<string, Promise<Jogo | null>>();
  /** Os já carregados, para o acesso síncrono (`vivo`, varredura). */
  const vivos = new Map<string, Jogo>();
  /**
   * As filas soltas: de jogos que já não estão em `vivos` (esquecidos) e ainda têm gravação
   * pendente, que seguem gravando o que faltou. As dos vivos o `parar` alcança por `vivos`. A
   * varredura tira as que esvaziaram ou desistiram (estas não tentam mais sozinhas).
   */
  const soltas = new Set<Fila>();
  let parado = false;
  let cancelarVarredura: (() => void) | null = null;

  async function carregar(codigo: string): Promise<Jogo | null> {
    const registro = await repositorio.carregarJogo(codigo, deps.agora());
    if (registro === null || registro.apagado) return null;
    const agora = deps.agora();
    const retomado = retomar(registro.estado, agora);
    // A fila nasce antes do cérebro; o `aoMudar` chega ao cérebro por esta referência,
    // preenchida logo depois do `criarCerebro`.
    let cerebro: Cerebro | null = null;
    const fila = criarFila({
      repositorio,
      deps,
      estadoGravado: registro.estado,
      limite: LIMITE_FILA,
      aoMudar: () => cerebro?.difundir(),
    });
    if (parado) fila.parar();
    cerebro = criarCerebro({ estado: retomado.estado, carga: deps.novoId(), deps, gravador: fila });
    // A rodada parada pelo `retomar` (se havia) fica gravada.
    fila.enfileirar(registro.estado, retomado.estado, retomado.eventos, agora);
    return {
      cerebro,
      fila,
      organizadorId: registro.organizadorId,
      segredoTelao: registro.segredoTelao,
      reservas: 0,
      ultimoUso: agora,
    };
  }

  function iniciarCarga(codigo: string): Promise<Jogo | null> {
    const carga = carregar(codigo).then(
      (jogo) => {
        // Esquecido (apagado) durante a carga: não registra, e quem esperava recebe `null`.
        if (cargas.get(codigo) !== carga) {
          if (jogo !== null) soltar(jogo);
          return null;
        }
        // Parado durante a carga: a fila já nasceu parada (ou para aqui), o jogo não fica vivo e
        // quem esperava recebe `BancoIndisponivel` (o cliente reconecta noutro processo).
        if (parado) {
          cargas.delete(codigo);
          if (jogo === null) return null;
          jogo.fila.parar();
          jogo.cerebro.desligar();
          throw new BancoIndisponivel();
        }
        if (jogo === null) cargas.delete(codigo);
        else vivos.set(codigo, jogo);
        return jogo;
      },
      (e: unknown) => {
        if (cargas.get(codigo) === carga) cargas.delete(codigo);
        throw e;
      },
    );
    cargas.set(codigo, carga);
    return carga;
  }

  /** Desliga o cérebro e, se a fila ainda tem o que gravar, guarda-a entre as soltas. */
  function soltar(jogo: Jogo): void {
    jogo.cerebro.desligar();
    if (!jogo.fila.vazia() && !jogo.fila.desistiu()) soltas.add(jogo.fila);
  }

  function descarregar(codigo: string): void {
    const jogo = vivos.get(codigo);
    if (jogo !== undefined) soltar(jogo);
    vivos.delete(codigo);
    cargas.delete(codigo);
  }

  /** `true` se as filas esvaziaram antes do prazo. */
  function esperarFilas(jogos: Jogo[], prazoMs: number): Promise<boolean> {
    const limite = deps.agora() + prazoMs;
    return new Promise<boolean>((resolver) => {
      const conferir = () => {
        if (jogos.every((j) => j.fila.vazia())) resolver(true);
        else if (deps.agora() >= limite) resolver(false);
        else deps.agendar(conferir, ESPERA_FILAS_MS);
      };
      conferir();
    });
  }

  function varrer(): void {
    const agora = deps.agora();
    for (const [codigo, jogo] of [...vivos]) {
      // Em uso (cliente, rodada, timer ou fila): os 10 min contam de quando ficar ocioso, e não
      // do último `obter`, que pode ter sido horas antes.
      if (!jogo.cerebro.ocioso()) jogo.ultimoUso = agora;
      else if (jogo.reservas === 0 && agora - jogo.ultimoUso >= ociosoMs) descarregar(codigo);
    }
    for (const fila of soltas) if (fila.vazia() || fila.desistiu()) soltas.delete(fila);
    cancelarVarredura = deps.agendar(varrer, VARREDURA_MS);
  }
  cancelarVarredura = deps.agendar(varrer, VARREDURA_MS);

  return {
    async obter(codigo) {
      for (;;) {
        const carga = cargas.get(codigo) ?? iniciarCarga(codigo);
        const jogo = await carga;
        if (jogo === null) return null;
        // Defesa: o jogo saiu do mapa entre o fim da carga e esta continuação; carrega de novo.
        if (vivos.get(codigo) !== jogo) continue;
        jogo.reservas += 1;
        jogo.ultimoUso = deps.agora();
        let liberado = false;
        return {
          cerebro: jogo.cerebro,
          organizadorId: jogo.organizadorId,
          segredoTelao: jogo.segredoTelao,
          liberar() {
            if (liberado) return;
            liberado = true;
            jogo.reservas -= 1;
            jogo.ultimoUso = deps.agora();
          },
        };
      }
    },
    async aguardarFilas(prazoMs) {
      const jogos = [...vivos.values()];
      if (await esperarFilas(jogos, prazoMs)) return;
      for (const jogo of jogos) {
        if (jogo.fila.vazia()) continue;
        deps.log.erro("filasPendentes", {
          codigo: jogo.cerebro.codigo,
          eventos: jogo.fila.pendentes(),
        });
      }
    },
    async pararRodada(codigo) {
      const jogo = vivos.get(codigo);
      if (jogo === undefined || rodadaEmAndamento(jogo.cerebro.estado()) === null) return;
      jogo.cerebro.daMesa({ tipo: "parar" });
      await esperarFilas([jogo], PRAZO_PARAR_RODADA_MS);
    },
    vivo: (codigo) => vivos.get(codigo)?.cerebro ?? null,
    esquecer: descarregar,
    trocarSegredo(codigo, segredo) {
      const jogo = vivos.get(codigo);
      if (jogo !== undefined) jogo.segredoTelao = segredo;
    },
    filasSoltas: () => soltas.size,
    parar() {
      parado = true;
      cancelarVarredura?.();
      cancelarVarredura = null;
      for (const jogo of vivos.values()) {
        jogo.fila.parar();
        jogo.cerebro.desligar();
      }
      for (const fila of soltas) fila.parar();
      soltas.clear();
    },
  };
}
