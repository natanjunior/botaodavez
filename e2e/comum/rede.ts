import type { Page, WebSocketRoute } from "@playwright/test";

export type ModoRede = "setOffline" | "routeWebSocket" | "ambos";

/**
 * O modo que a prova (`prova.spec.ts`) mostrou derrubar o WebSocket nos dois celulares: com o
 * `setOffline`, a mesa não via o jogador `offline` em 2000 ms nem no Pixel 7 nem no iPhone 14.
 */
export const MODO_REDE: ModoRede = "routeWebSocket";

export type Rede = {
  cair(): Promise<void>;
  voltar(): Promise<void>;
  /**
   * Com `cairNoToque`: o `ms` do primeiro `responder` com tempo que a página mandou (o medido no
   * toque). Esse envio não chega ao servidor: a rede cai no mesmo instante.
   */
  medido: Promise<number>;
};

/** O `ms` de um `responder` com tempo, ou `null` para qualquer outra mensagem. */
function msDoResponder(mensagem: string | Buffer): number | null {
  if (typeof mensagem !== "string") return null;
  try {
    const m = JSON.parse(mensagem) as { tipo?: string; resposta?: { tipo?: string; ms?: number } };
    if (m.tipo === "responder" && m.resposta?.tipo === "tempo" && typeof m.resposta.ms === "number")
      return m.resposta.ms;
  } catch {
    // não é JSON: segue
  }
  return null;
}

/**
 * Derruba e devolve a rede da página. Chame **antes** do `page.goto`: o `routeWebSocket` só pega
 * as conexões abertas depois dele.
 * - `setOffline`: a rede do contexto inteiro cai;
 * - `routeWebSocket`: cada `/ws/` passa por aqui e liga ao servidor enquanto a rede está de pé;
 *   `cair` fecha os dois lados de cada par e, até `voltar`, toda conexão nova fecha na hora (1001);
 * - `ambos`: o `routeWebSocket` e o `setOffline` juntos, como num celular que perde o Wi-Fi: o
 *   socket cai na hora (o `setOffline` sozinho não o derruba) e o `online` do `voltar` chega à
 *   página, que reconecta pelo `tentarAgora` sem esperar a próxima tentativa.
 *
 * Com `cairNoToque` (não vale no `setOffline`), o primeiro `responder` com tempo não passa: a rede
 * cai no mesmo quadro do toque (CEN-37) e o `medido` devolve o `ms` que a página mediu.
 */
export async function controlarRede(
  page: Page,
  modo: ModoRede = MODO_REDE,
  { cairNoToque = false }: { cairNoToque?: boolean } = {},
): Promise<Rede> {
  let medir: (ms: number) => void = () => {};
  const medido = new Promise<number>((pronto) => {
    medir = pronto;
  });
  if (modo === "setOffline") {
    if (cairNoToque) throw new Error("O cairNoToque precisa do routeWebSocket");
    return {
      cair: () => page.context().setOffline(true),
      voltar: () => page.context().setOffline(false),
      medido,
    };
  }

  let dePe = true;
  let segurar = cairNoToque;
  const pares = new Set<{ pagina: WebSocketRoute; servidor: WebSocketRoute }>();
  await page.routeWebSocket(/\/ws\//, (pagina) => {
    if (!dePe) {
      void pagina.close({ code: 1001 });
      return;
    }
    const par = { pagina, servidor: pagina.connectToServer() };
    pares.add(par);
    // com um `onMessage` próprio, o Playwright deixa de repassar as mensagens da página
    pagina.onMessage((mensagem) => {
      const ms = segurar ? msDoResponder(mensagem) : null;
      if (ms === null) {
        par.servidor.send(mensagem);
        return;
      }
      segurar = false;
      medir(ms);
      void rede.cair();
    });
    // com um `onClose` próprio, o Playwright deixa de repassar o fechamento: repasse à mão
    pagina.onClose(() => {
      pares.delete(par);
      void par.servidor.close();
    });
  });
  const contexto = page.context();
  const rede: Rede = {
    medido,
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
      if (modo === "ambos") await contexto.setOffline(true);
    },
    async voltar() {
      // libera antes: o `online` dispara o `tentarAgora`, e o socket novo tem de passar
      dePe = true;
      if (modo === "ambos") await contexto.setOffline(false);
    },
  };
  return rede;
}
