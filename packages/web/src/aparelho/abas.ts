import { useEffect, useSyncExternalStore } from "react";

/**
 * As outras abas do app no mesmo navegador (spec E6 §6.5, D-92): a mesa e o telão costumam estar
 * no computador do organizador, e o `skipWaiting` de uma aba troca o SW de todas. Cada aba anuncia
 * num `BroadcastChannel("bdv")` se está ocupada (rodada, revelação, escalado) e responde a quem
 * pergunta; a ATUALIZAR só aparece se nenhuma outra respondeu "ocupada". Sem `BroadcastChannel`,
 * vale só a regra da própria aba.
 */

export type MensagemAba =
  | { tipo: "pergunta" }
  | { tipo: "estado"; aba: string; ocupada: boolean }
  | { tipo: "saiu"; aba: string };

export type Abas = {
  /** Anuncia o estado desta aba às outras. */
  definir(ocupada: boolean): void;
  /** Alguma **outra** aba disse que está ocupada (e não saiu depois). */
  outraOcupada(): boolean;
  /** Chamado a cada mudança do `outraOcupada()`; devolve quem larga. */
  assinar(f: () => void): () => void;
  /** Pede às outras abas o estado delas. */
  perguntar(): void;
  /**
   * Pergunta e espera: `true` na primeira outra aba que responde ocupada dentro do prazo, senão
   * `false` (sem `BroadcastChannel`, `false` na hora). Nenhuma mensagem nova no canal: uma aba de
   * versão antiga responde com o `estado` de sempre.
   */
  perguntarOcupada(prazoMs: number): Promise<boolean>;
  /** Avisa que esta aba saiu e solta o canal. */
  fechar(): void;
};

const NOME_CANAL = "bdv";

/** Uma mensagem de outra aba; outra versão do app pode mandar formas que esta não conhece. */
function lerMensagem(dados: unknown): MensagemAba | null {
  if (typeof dados !== "object" || dados === null) return null;
  const m = dados as Record<string, unknown>;
  if (m.tipo === "pergunta") return { tipo: "pergunta" };
  if (typeof m.aba !== "string") return null;
  if (m.tipo === "saiu") return { tipo: "saiu", aba: m.aba };
  if (m.tipo === "estado" && typeof m.ocupada === "boolean")
    return { tipo: "estado", aba: m.aba, ocupada: m.ocupada };
  return null;
}

/** Sem `crypto.randomUUID` (só em contexto seguro): o id só precisa não repetir entre abas. */
function idNovo(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function criarAbas(p: { Canal?: typeof BroadcastChannel; id?: string } = {}): Abas {
  const Canal: typeof BroadcastChannel | undefined = p.Canal ?? globalThis.BroadcastChannel;
  const id = p.id ?? idNovo();
  let ocupada = false;
  /** O último estado anunciado por cada outra aba. */
  const outras = new Map<string, boolean>();
  const ouvintes = new Set<() => void>();
  /** Quem espera um `estado` ocupado de outra aba (o `perguntarOcupada`). */
  const esperandoOcupada = new Set<(ocupada: boolean) => void>();
  let canal: BroadcastChannel | null = null;
  try {
    canal = typeof Canal === "function" ? new Canal(NOME_CANAL) : null;
  } catch {
    canal = null;
  }

  function contarOcupadas(): boolean {
    for (const v of outras.values()) if (v) return true;
    return false;
  }

  function mandar(m: MensagemAba) {
    try {
      canal?.postMessage(m);
    } catch {
      // canal já fechado: nada a avisar
    }
  }

  function mudar(f: () => void) {
    const antes = contarOcupadas();
    f();
    if (contarOcupadas() !== antes) for (const o of [...ouvintes]) o();
  }

  function aoMensagem(e: Event) {
    const m = lerMensagem((e as MessageEvent).data);
    if (m === null) return;
    switch (m.tipo) {
      case "pergunta":
        mandar({ tipo: "estado", aba: id, ocupada });
        return;
      case "estado":
        if (m.aba === id) return;
        mudar(() => outras.set(m.aba, m.ocupada));
        if (m.ocupada) for (const f of [...esperandoOcupada]) f(true);
        return;
      case "saiu":
        mudar(() => outras.delete(m.aba));
        return;
    }
  }

  const aoSair = () => mandar({ tipo: "saiu", aba: id });
  // a página que volta do bfcache anuncia de novo: as outras a esqueceram no `pagehide`
  const aoVoltar = (e: PageTransitionEvent) => {
    if (e.persisted) mandar({ tipo: "estado", aba: id, ocupada });
  };

  canal?.addEventListener("message", aoMensagem);
  if (canal !== null) {
    window.addEventListener("pagehide", aoSair);
    window.addEventListener("pageshow", aoVoltar);
  }

  return {
    definir(o) {
      ocupada = o;
      mandar({ tipo: "estado", aba: id, ocupada });
    },
    outraOcupada: contarOcupadas,
    assinar(f) {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    perguntar() {
      mandar({ tipo: "pergunta" });
    },
    perguntarOcupada(prazoMs) {
      if (canal === null) return Promise.resolve(false);
      return new Promise<boolean>((resolver) => {
        const responder = (ocupada: boolean) => {
          clearTimeout(prazo);
          esperandoOcupada.delete(responder);
          resolver(ocupada);
        };
        const prazo = setTimeout(() => responder(false), prazoMs);
        esperandoOcupada.add(responder);
        mandar({ tipo: "pergunta" });
      });
    },
    fechar() {
      aoSair();
      window.removeEventListener("pagehide", aoSair);
      window.removeEventListener("pageshow", aoVoltar);
      canal?.removeEventListener("message", aoMensagem);
      canal?.close();
      canal = null;
      outras.clear();
      ouvintes.clear();
      for (const f of [...esperandoOcupada]) f(false);
    },
  };
}

let daPagina: Abas | null = null;

/** As abas vistas desta página: uma instância só, criada na primeira vez que alguém pede. */
export function abasDaPagina(): Abas {
  daPagina ??= criarAbas();
  return daPagina;
}

/** Só para testes: fecha a instância da página (a próxima `abasDaPagina()` cria outra). */
export function __zerarAbas(): void {
  daPagina?.fechar();
  daPagina = null;
}

/**
 * Anuncia se esta aba está ocupada e devolve se **outra** está. Pergunta às outras ao montar; ao
 * desmontar (a tela saiu), a aba deixa de contar como ocupada.
 */
export function useAbaOcupada(ocupada: boolean): boolean {
  const abas = abasDaPagina();
  useEffect(() => {
    abas.definir(ocupada);
  }, [abas, ocupada]);
  useEffect(() => {
    abas.perguntar();
    return () => abas.definir(false);
  }, [abas]);
  return useSyncExternalStore(abas.assinar, abas.outraOcupada, () => false);
}
