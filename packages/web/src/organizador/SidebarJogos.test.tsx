import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useParams,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SidebarProvider } from "../componentes/ui/sidebar.tsx";
import { mesaLarga } from "../teste/larguraDaMesa.ts";
import type { ApiJogos, JogoDaLista, RespostaApi } from "./api.ts";
import { type JogoAberto, JogoAbertoProvider, useAnunciarJogoAberto } from "./jogoAberto.tsx";
import { SidebarJogos } from "./SidebarJogos.tsx";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { trocarSessaoDaPagina } from "./sessaoDaPagina.ts";

/** Promessas que o teste resolve na hora que quiser, uma por chamada. */
function fila<A extends unknown[], T>() {
  const pendentes: ((valor: T) => void)[] = [];
  const chamar = vi.fn(
    (..._argumentos: A) => new Promise<T>((resolver) => void pendentes.push(resolver)),
  );
  async function responder(valor: T) {
    const resolver = pendentes.shift();
    if (resolver === undefined) throw new Error("nenhum pedido esperando resposta");
    await act(async () => resolver(valor));
  }
  return { chamar, responder };
}

function jogo(p: Partial<JogoDaLista> = {}): JogoDaLista {
  return { codigo: "K7M4Q", nome: "Natal 2026", encerrado: false, rodadas: 40, criadoEm: 1, ...p };
}

const ok = <T,>(valor: T) => ({ ok: true, valor }) as const;
const tecla = (name: string) => screen.getByRole("button", { name });

function sessaoFalsa(): Sessao {
  const estado: EstadoSessao = { tipo: "com", email: "o@x.com" };
  return {
    entrar: async () => "ok",
    sair: vi.fn(async () => {}),
    jwt: async () => "jwt",
    renovar: async () => "jwt",
    estado: () => estado,
    assinar: () => () => {},
  };
}

let anunciado: JogoAberto | null = null;
let anunciar: (jogo: JogoAberto | null) => void = () => {};
function Anuncia() {
  const [jogo, setJogo] = useState(anunciado);
  anunciar = setJogo;
  useAnunciarJogoAberto(jogo);
  return null;
}

async function montar(caminho = "/mesa") {
  const listar = fila<[], RespostaApi<JogoDaLista[]>>();
  const criar = fila<[], RespostaApi<{ codigo: string; nome: string }>>();
  const apagar = fila<[string, string], RespostaApi<null>>();
  const api: ApiJogos = {
    listar: listar.chamar,
    criar: criar.chamar,
    apagar: apagar.chamar,
    linkTelao: vi.fn(),
    trocarLinkTelao: vi.fn(),
  };
  const raiz = createRootRoute({ component: Outlet });
  const layout = createRoute({
    getParentRoute: () => raiz,
    path: "mesa",
    component: function Layout() {
      const params = useParams({ strict: false });
      return (
        <JogoAbertoProvider>
          <SidebarProvider>
            <SidebarJogos api={api} codigoAtual={params.codigo ?? null} />
            <Anuncia />
            <Outlet />
          </SidebarProvider>
        </JogoAbertoProvider>
      );
    },
  });
  const indice = createRoute({ getParentRoute: () => layout, path: "/", component: () => null });
  const mesa = createRoute({
    getParentRoute: () => layout,
    path: "$codigo",
    component: () => null,
  });
  const history = createMemoryHistory({ initialEntries: [caminho] });
  const roteador = createRouter({
    routeTree: raiz.addChildren([layout.addChildren([indice, mesa])]),
    history,
  });
  render(<RouterProvider router={roteador} />);
  await waitFor(() => expect(listar.chamar).toHaveBeenCalled());
  return { listar, criar, apagar, history, usuario: userEvent.setup() };
}

let sessao: Sessao;
beforeEach(() => {
  mesaLarga();
  anunciado = null;
  sessao = sessaoFalsa();
  trocarSessaoDaPagina(sessao);
});
afterEach(() => {
  trocarSessaoDaPagina(null);
  vi.restoreAllMocks();
});

test("NOVO JOGO com clique duplo cria um jogo só", async () => {
  const { listar, criar, history, usuario } = await montar();
  await listar.responder(ok([]));
  await usuario.dblClick(tecla("NOVO JOGO"));
  expect(criar.chamar).toHaveBeenCalledTimes(1);
  await criar.responder(ok({ codigo: "B3CDF", nome: "Jogo novo" }));
  await waitFor(() => expect(history.location.pathname).toBe("/mesa/B3CDF"));
});

test("abertos antes dos encerrados e o atual com aria-current", async () => {
  const { listar } = await montar("/mesa/H9JKM");
  await listar.responder(
    ok([
      jogo({ encerrado: true, rodadas: 12 }),
      jogo({ codigo: "H9JKM", nome: "Réveillon", rodadas: 1 }),
    ]),
  );
  const linhas = within(screen.getByRole("list", { name: "MEUS JOGOS" })).getAllByRole("listitem");
  expect(linhas.map((l) => l.querySelector("a")?.textContent)).toEqual([
    "RéveillonH9JKM · aberto · 1 rodada",
    "Natal 2026K7M4Q · encerrado",
  ]);
  expect(screen.getByRole("link", { current: "page" }).textContent).toContain("Réveillon");
  expect(linhas[1]?.hasAttribute("data-encerrado")).toBe(true);
});

test("dois jogos com o mesmo nome se distinguem pelo código", async () => {
  const { listar } = await montar();
  await listar.responder(ok([jogo(), jogo({ codigo: "B3CDF", rodadas: 0 })]));
  expect(screen.getByText("K7M4Q · aberto · 40 rodadas")).toBeDefined();
  expect(screen.getByText("B3CDF · aberto · 0 rodadas")).toBeDefined();
});

test("⋯ APAGAR pede a frase pelas rodadas e, apagando o aberto, vai a /mesa", async () => {
  const { listar, apagar, history, usuario } = await montar("/mesa/K7M4Q");
  await listar.responder(ok([jogo()]));
  await usuario.click(tecla("Mais opções de Natal 2026"));
  await usuario.click(await screen.findByRole("menuitem", { name: "APAGAR" }));
  const janela = await screen.findByRole("alertdialog");
  expect(janela.textContent).toContain(
    "O jogo e as 40 rodadas saem da sua lista. Não dá para desfazer.",
  );
  await usuario.type(within(janela).getByLabelText("Nome ou código do jogo"), "K7M4Q");
  await usuario.click(within(janela).getByRole("button", { name: "APAGAR" }));
  expect(apagar.chamar).toHaveBeenCalledWith("K7M4Q", "K7M4Q");
  await apagar.responder(ok(null));
  await waitFor(() => expect(history.location.pathname).toBe("/mesa"));
});

test("N11 · SAIR abre a confirmação e só sai no SAIR dela", async () => {
  const { listar, usuario } = await montar();
  await listar.responder(ok([]));
  expect(screen.getByText("o@x.com")).toBeDefined();
  await usuario.click(tecla("SAIR"));
  const janela = await screen.findByRole("alertdialog");
  expect(within(janela).getByText("Sair da conta neste aparelho?")).toBeDefined();
  expect(
    within(janela).getByText("Os jogos continuam. Para voltar, entre com e-mail e senha."),
  ).toBeDefined();
  expect(sessao.sair).not.toHaveBeenCalled();
  await usuario.click(within(janela).getByRole("button", { name: "SAIR" }));
  expect(sessao.sair).toHaveBeenCalledTimes(1);
});

test("o anúncio de nome novo do jogo aberto relê a lista", async () => {
  anunciado = { codigo: "K7M4Q", nome: "Natal 2026", encerrado: false };
  const { listar } = await montar("/mesa/K7M4Q");
  await listar.responder(ok([jogo()]));
  // o mesmo nome e o mesmo encerrado da lista: nada a reler
  expect(listar.chamar).toHaveBeenCalledTimes(1);
  act(() => anunciar({ codigo: "K7M4Q", nome: "Ceia", encerrado: false }));
  expect(listar.chamar).toHaveBeenCalledTimes(2);
  await listar.responder(ok([jogo({ nome: "Ceia" })]));
  expect(screen.getByText("Ceia")).toBeDefined();
});
