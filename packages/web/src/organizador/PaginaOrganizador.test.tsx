import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App.tsx";
import { criarRoteador } from "../rotas.tsx";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { PaginaOrganizador, useTituloDaPagina } from "./PaginaOrganizador.tsx";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { trocarSessaoDaPagina } from "./sessaoDaPagina.ts";

/** Sessão de mentira: `entrar` passa a `com`, `sair` volta a `sem`. */
function sessaoFalsa(inicial: EstadoSessao) {
  let atual = inicial;
  const ouvintes = new Set<() => void>();
  function mudar(novo: EstadoSessao) {
    atual = novo;
    for (const ouvinte of [...ouvintes]) ouvinte();
  }
  const sessao: Sessao = {
    entrar: vi.fn(async (email: string) => {
      mudar({ tipo: "com", email });
      return "ok" as const;
    }),
    sair: vi.fn(async () => mudar({ tipo: "sem" })),
    jwt: async () => null,
    renovar: async () => null,
    estado: () => atual,
    assinar(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
  };
  return sessao;
}

/** Só a página, sem as rotas do app: o filho é o que o teste quiser. */
function montarPagina(filho: ReactNode, voltar = false) {
  const raiz = createRootRoute({
    component: () => <PaginaOrganizador voltar={voltar}>{filho}</PaginaOrganizador>,
  });
  const roteador = createRouter({
    routeTree: raiz,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={roteador} />);
}

beforeEach(() => localStorage.clear());
afterEach(() => trocarSessaoDaPagina(null));

test("CEN-01 · entrar troca o login pelo conteúdo sem mudar a URL", async () => {
  const sessao = sessaoFalsa({ tipo: "sem" });
  trocarSessaoDaPagina(sessao);
  // a mesa conecta depois do login: sem isto, o WebSocket do jsdom tentaria a rede
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  try {
    const history = createMemoryHistory({ initialEntries: ["/mesa/K7M4Q"] });
    render(<App roteador={criarRoteador(history)} />);

    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText("E-MAIL"), "o@x.com");
    await usuario.type(screen.getByLabelText("SENHA"), "segredo");
    await usuario.click(screen.getByRole("button", { name: "ENTRAR" }));

    // a mesa do mesmo jogo, conectando
    await waitFor(() => expect(WebSocketFalso.ultima().url).toContain("/ws/K7M4Q"));
    expect(screen.queryByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeNull();
    expect(history.location.pathname).toBe("/mesa/K7M4Q");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("SAIR chama sair e volta ao login", async () => {
  const sessao = sessaoFalsa({ tipo: "com", email: "o@x.com" });
  trocarSessaoDaPagina(sessao);
  montarPagina(<p>conteúdo</p>);

  expect(await screen.findByText("conteúdo")).toBeDefined();
  await userEvent.setup().click(screen.getByRole("button", { name: "SAIR" }));

  expect(sessao.sair).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeDefined();
  expect(screen.queryByText("conteúdo")).toBeNull();
});

function ComTitulo({ nome }: { nome: string | null }) {
  useTituloDaPagina(nome);
  return <p>mesa</p>;
}

test("o cabeçalho mostra o nome do produto sem mesa e o nome do jogo que a tela informa", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  montarPagina(<ComTitulo nome="Ceia" />, true);
  expect(await screen.findByRole("heading", { level: 1, name: "Ceia" })).toBeDefined();
  expect(screen.getByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeDefined();
});

test("sem nome do jogo (lista ou antes do retrato) o cabeçalho é o nome do produto", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  montarPagina(<ComTitulo nome={null} />);
  expect(await screen.findByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeNull();
});

test("sessão carregando mostra a MESA carregando, sem login nem conteúdo", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "carregando" }));
  montarPagina(<p>conteúdo</p>);
  expect(await screen.findByText("Carregando…")).toBeDefined();
  expect(screen.queryByText("conteúdo")).toBeNull();
  expect(screen.queryByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeNull();
});
