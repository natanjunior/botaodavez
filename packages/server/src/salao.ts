import { retomar } from "@bdv/domain";
import { type Cerebro, criarCerebro } from "./cerebro/cerebro.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import { criarFila, type Fila, LIMITE_FILA } from "./persistencia/fila.ts";
import type { Repositorio } from "./persistencia/repositorio.ts";

/** A varredura que descarrega os jogos ociosos roda a cada minuto. */
export const VARREDURA_MS = 60_000;
/** Padrão do `ociosoMs`: 10 min sem uso. */
export const OCIOSO_MS = 600_000;
/** De quanto em quanto o `aguardarFilas` confere as filas. */
const ESPERA_FILAS_MS = 50;

export type Salao = {
  /** null = não existe ou apagado. Lança BancoIndisponivel. `liberar` desfaz a reserva. */
  obter(codigo: string): Promise<{
    cerebro: Cerebro;
    organizadorId: string;
    segredoTelao: string;
    liberar(): void;
  } | null>;
  aguardarFilas(prazoMs: number): Promise<void>;
  /** Só se já estiver carregado (usado pela API ao apagar e trocar o telão). */
  vivo(codigo: string): Cerebro | null;
  esquecer(codigo: string): void; // desliga e remove (apagar)
  trocarSegredo(codigo: string, segredo: string): void;
  /** Cancela a varredura e as novas tentativas de todas as filas; nada mais é agendado. */
  parar(): void;
};

type Jogo = {
  cerebro: Cerebro;
  fila: Fila;
  organizadorId: string;
  segredoTelao: string;
  reservas: number;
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
   * Todas as filas que podem ter gravação pendente, inclusive as de jogos esquecidos (que seguem
   * gravando o que faltou), para o `parar` alcançar. A varredura tira as vazias.
   */
  const filas = new Set<Fila>();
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
    filas.add(fila);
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
          jogo?.cerebro.desligar();
          return null;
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

  function descarregar(codigo: string): void {
    vivos.get(codigo)?.cerebro.desligar();
    vivos.delete(codigo);
    cargas.delete(codigo);
  }

  function varrer(): void {
    const agora = deps.agora();
    for (const [codigo, jogo] of [...vivos])
      if (jogo.reservas === 0 && jogo.cerebro.ocioso() && agora - jogo.ultimoUso >= ociosoMs)
        descarregar(codigo);
    for (const fila of filas) if (fila.vazia()) filas.delete(fila);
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
    aguardarFilas(prazoMs) {
      const limite = deps.agora() + prazoMs;
      return new Promise<void>((resolver) => {
        const conferir = () => {
          const vazias = [...vivos.values()].every((j) => j.fila.vazia());
          if (vazias || deps.agora() >= limite) resolver();
          else deps.agendar(conferir, ESPERA_FILAS_MS);
        };
        conferir();
      });
    },
    vivo: (codigo) => vivos.get(codigo)?.cerebro ?? null,
    esquecer: descarregar,
    trocarSegredo(codigo, segredo) {
      const jogo = vivos.get(codigo);
      if (jogo !== undefined) jogo.segredoTelao = segredo;
    },
    parar() {
      parado = true;
      cancelarVarredura?.();
      cancelarVarredura = null;
      for (const fila of filas) fila.parar();
    },
  };
}
