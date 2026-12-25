import type { Page, WebSocketRoute } from "@playwright/test";

export type ModoRede = "setOffline" | "routeWebSocket";

/**
 * O modo que a prova (`prova.spec.ts`) mostrou derrubar o WebSocket nos dois celulares: com o
 * `setOffline`, a mesa não via o jogador `offline` em 2000 ms nem no Pixel 7 nem no iPhone 14.
 */
export const MODO_REDE: ModoRede = "routeWebSocket";

export type Rede = { cair(): Promise<void>; voltar(): Promise<void> };

/**
 * Derruba e devolve a rede da página. Chame **antes** do `page.goto`: o `routeWebSocket` só pega
 * as conexões abertas depois dele.
 * - `setOffline`: a rede do contexto inteiro cai;
 * - `routeWebSocket`: cada `/ws/` passa por aqui e liga ao servidor enquanto a rede está de pé;
 *   `cair` fecha os dois lados de cada par e, até `voltar`, toda conexão nova fecha na hora (1001).
 */
export async function controlarRede(page: Page, modo: ModoRede = MODO_REDE): Promise<Rede> {
  if (modo === "setOffline") {
    return {
      cair: () => page.context().setOffline(true),
      voltar: () => page.context().setOffline(false),
    };
  }

  let dePe = true;
  const pares = new Set<{ pagina: WebSocketRoute; servidor: WebSocketRoute }>();
  await page.routeWebSocket(/\/ws\//, (pagina) => {
    if (!dePe) {
      void pagina.close({ code: 1001 });
      return;
    }
    const par = { pagina, servidor: pagina.connectToServer() };
    pares.add(par);
    // com um `onClose` próprio, o Playwright deixa de repassar o fechamento: repasse à mão
    pagina.onClose(() => {
      pares.delete(par);
      void par.servidor.close();
    });
  });
  return {
    async cair() {
      dePe = false;
      const agora = [...pares];
      pares.clear();
      await Promise.all(
        agora.flatMap(({ pagina, servidor }) => [
          pagina.close({ code: 1001 }),
          servidor.close({ code: 1001 }),
        ]),
      );
    },
    async voltar() {
      dePe = true;
    },
  };
}
