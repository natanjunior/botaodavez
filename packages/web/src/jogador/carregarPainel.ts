/**
 * O painel do avatar é um pedaço preguiçoso (spec R1 §6.2 e §7.4): o celular leva só a barra, e o
 * `import()` do painel sai quando a página fica ociosa, para o primeiro toque no avatar abrir sem
 * espera. Não é `React.lazy`: o `lazy` guardaria para sempre uma promessa rejeitada.
 */

/** Espera da reserva quando o navegador não tem `requestIdleCallback` (o Safari). */
const RESERVA_SEM_OCIOSO_MS = 2000;

/**
 * Uma promessa única para o `importar`: duas chamadas dividem o mesmo import, e uma falha limpa a
 * promessa, para a próxima chamada tentar de novo. Exportado para os testes.
 */
export function criarCarregador<M>(importar: () => Promise<M>): {
  carregar(): Promise<M>;
  preCarregar(): void;
} {
  let promessa: Promise<M> | null = null;
  function carregar(): Promise<M> {
    if (promessa === null) {
      const esta = importar();
      promessa = esta;
      esta.catch(() => {
        if (promessa === esta) promessa = null;
      });
    }
    return promessa;
  }
  function preCarregar(): void {
    const buscar = () => {
      // a falha aqui não é de ninguém: o toque no avatar tenta de novo e mostra o aviso
      carregar().catch(() => {});
    };
    if (typeof globalThis.requestIdleCallback === "function") {
      globalThis.requestIdleCallback(buscar);
    } else {
      setTimeout(buscar, RESERVA_SEM_OCIOSO_MS);
    }
  }
  return { carregar, preCarregar };
}

const painel = criarCarregador(() => import("./PainelJogador.tsx"));

export function carregarPainel(): Promise<typeof import("./PainelJogador.tsx")> {
  return painel.carregar();
}

export function preCarregarPainel(): void {
  painel.preCarregar();
}
