/**
 * As rotas do app, em código (sem o plugin de arquivos). `/` e `/$codigo` são do jogador (E4);
 * `/mesa` (o layout com a sidebar, R1), `/mesa/$codigo` e `/t/$codigo` são do organizador e do
 * telão (E5). As rotas estáticas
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
import { AvisoVersao } from "./aparelho/AvisoVersao.tsx";
import { marcarAppQuebrado, useVersaoNova } from "./aparelho/versao.ts";
import { Aviso } from "./componentes/Aviso.tsx";
import { Tecla } from "./componentes/Tecla.tsx";
import { TelaInicio } from "./jogador/TelaInicio.tsx";
import { TelaJogo } from "./jogador/TelaJogo.tsx";
import { ERRO_PROGRAMA, NOME_PRODUTO, RECARREGAR } from "./jogador/textos.ts";

/**
 * Uma rota que lançou erro ao carregar ou desenhar (spec E6 §6.5, D-92): nunca a tela branca. O
 * caso de verdade é o pedaço preguiçoso (mesa, telão) que sumiu depois que outra aba trocou o SW,
 * e um *chunk* que sumiu chega aqui por dois caminhos (o `lazyRouteComponent` do TanStack,
 * `lazyRouteComponent.js:30-38`):
 *
 * 1. erro de *module not found* (o `import()` rejeita com a mensagem do navegador): o
 *    `lazyRouteComponent` **recarrega a página uma vez** antes de chegar aqui, guardando
 *    `tanstack_router_reload:<mensagem>` no `sessionStorage`; na segunda falha, o erro chega a este
 *    componente. Com o SW servindo o `index.html` novo, o recarregar costuma bastar;
 * 2. com o `vite:preloadError` cancelado (o `preventDefault` do `aparelho/pwa.ts`), o
 *    `__vitePreload` resolve `undefined`, e o acesso ao export vira `TypeError`, que vem direto
 *    para cá sem recarregar; o `marcarAppQuebrado` já foi chamado pelo ouvinte.
 *
 * Nos dois caminhos o app já está marcado como quebrado quando o erro chega aqui: pelo ouvinte do
 * `vite:preloadError` ou pelo `carregarPedaco` em volta de cada `import()` das rotas. Aqui não há
 * rodada nesta aba: o "Atualize o app" aparece com a ATUALIZAR (que recarrega), a não ser que outra
 * aba esteja numa rodada.
 *
 * Qualquer outro erro é de programa (o código carregou e lançou ao desenhar): o mesmo "Algo deu
 * errado" do fechamento 4400, com RECARREGAR, sem marcar o app quebrado (D-97).
 */
function ErroDaRota() {
  const { appQuebrado } = useVersaoNova();
  return (
    <main className="jogador">
      <h1 className="sr-only">{NOME_PRODUTO}</h1>
      {appQuebrado ? (
        <AvisoVersao livre semRodada precisaAtualizar={false} />
      ) : (
        <Aviso
          tipo="alerta"
          texto={ERRO_PROGRAMA}
          acao={<Tecla onClick={() => window.location.reload()}>{RECARREGAR}</Tecla>}
        />
      )}
    </main>
  );
}

/** O `import()` de uma rota preguiçosa que, se falhar, marca o app quebrado antes de lançar. */
function carregarPedaco<T>(importar: () => Promise<T>): () => Promise<T> {
  return () =>
    importar().catch((erro: unknown) => {
      marcarAppQuebrado();
      throw erro;
    });
}

const raiz = createRootRoute({ component: Outlet, errorComponent: ErroDaRota });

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
  component: lazyRouteComponent(
    carregarPedaco(() => import("./organizador/rotasOrganizador.tsx")),
    "LayoutMesa",
  ),
});

const mesasIndice = createRoute({
  getParentRoute: () => mesas,
  path: "/",
  component: lazyRouteComponent(
    carregarPedaco(() => import("./organizador/rotasOrganizador.tsx")),
    "RotaJogos",
  ),
});

const mesa = createRoute({
  getParentRoute: () => mesas,
  path: "$codigo",
  component: lazyRouteComponent(
    carregarPedaco(() => import("./organizador/rotasOrganizador.tsx")),
    "RotaMesa",
  ),
});

const telao = createRoute({
  getParentRoute: () => raiz,
  path: "t/$codigo",
  component: lazyRouteComponent(
    carregarPedaco(() => import("./telao/rotaTelao.tsx")),
    "RotaTelao",
  ),
});

const arvore = raiz.addChildren([inicio, jogo, mesas.addChildren([mesasIndice, mesa]), telao]);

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
