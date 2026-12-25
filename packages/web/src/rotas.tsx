/**
 * As rotas do app, em código (sem o plugin de arquivos). `/` e `/$codigo` são do jogador (E4);
 * `/mesa`, `/mesa/$codigo` e `/t/$codigo` são do organizador e do telão (E5). As rotas estáticas
 * (`/mesa`) vencem a dinâmica (`/$codigo`) pelo ranqueamento do TanStack Router.
 */
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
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

// Mesa e telão chegam por `import()`: as telas deles carregam o `@supabase/auth-js`, que fica fora
// do pacote do celular. Nunca um import estático de `organizador/` ou `telao/` aqui.
const mesas = createRoute({
  getParentRoute: () => raiz,
  path: "mesa",
  component: lazyRouteComponent(() => import("./organizador/rotasOrganizador.tsx"), "RotaJogos"),
});

const mesa = createRoute({
  getParentRoute: () => raiz,
  path: "mesa/$codigo",
  component: lazyRouteComponent(() => import("./organizador/rotasOrganizador.tsx"), "RotaMesa"),
});

const telao = createRoute({
  getParentRoute: () => raiz,
  path: "t/$codigo",
  component: lazyRouteComponent(() => import("./telao/rotaTelao.tsx"), "RotaTelao"),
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
