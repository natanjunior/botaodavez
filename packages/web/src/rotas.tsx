/**
 * As rotas do app, em código (sem o plugin de arquivos). `/` e `/$codigo` são do jogador (E4); as
 * da mesa e do telão continuam vazias até a E5. As rotas estáticas (`/mesa`) vencem a dinâmica
 * (`/$codigo`) pelo ranqueamento do TanStack Router.
 */
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router";
import { TelaInicio } from "./jogador/TelaInicio.tsx";
import { TelaJogo } from "./jogador/TelaJogo.tsx";

const raiz = createRootRoute({ component: Outlet });

const inicio = createRoute({
  getParentRoute: () => raiz,
  path: "/",
  component: TelaInicio,
});

const jogo = createRoute({
  getParentRoute: () => raiz,
  path: "$codigo",
  component: function Jogo() {
    const { codigo } = jogo.useParams();
    return <TelaJogo codigo={codigo} />;
  },
});

const mesas = createRoute({
  getParentRoute: () => raiz,
  path: "mesa",
  component: () => (
    <main>
      <h1>Mesa</h1>
    </main>
  ),
});

const mesa = createRoute({
  getParentRoute: () => raiz,
  path: "mesa/$codigo",
  component: function Mesa() {
    const { codigo } = mesa.useParams();
    return (
      <main>
        <h1>{`Mesa ${codigo}`}</h1>
      </main>
    );
  },
});

const telao = createRoute({
  getParentRoute: () => raiz,
  path: "t/$codigo",
  component: function Telao() {
    const { codigo } = telao.useParams();
    return (
      <main>
        <h1>{`Telão ${codigo}`}</h1>
      </main>
    );
  },
});

const arvore = raiz.addChildren([inicio, jogo, mesas, mesa, telao]);

/** Sem `history`, usa o do navegador; os testes passam um `createMemoryHistory`. */
export function criarRoteador(history?: RouterHistory) {
  return createRouter({ routeTree: arvore, ...(history === undefined ? {} : { history }) });
}

export const roteador = criarRoteador();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof roteador;
  }
}
