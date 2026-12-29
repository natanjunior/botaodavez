import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App.tsx";
import { criarRoteador } from "../rotas.tsx";
import { mesaLarga } from "../teste/larguraDaMesa.ts";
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
function montarPagina(filho: ReactNode) {
  const raiz = createRootRoute({
    component: () => <PaginaOrganizador codigoAtual={null}>{filho}</PaginaOrganizador>,
  });
  const roteador = createRouter({
    routeTree: raiz,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={roteador} />);
}

beforeEach(() => {
  localStorage.clear();
  mesaLarga();
});
afterEach(() => {
  trocarSessaoDaPagina(null);
  vi.restoreAllMocks();
});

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

test("sem sessão, o login", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "sem" }));
  montarPagina(<p>conteúdo</p>);
  expect(await screen.findByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeDefined();
  expect(screen.queryByText("conteúdo")).toBeNull();
  expect(document.querySelector('[data-slot="sidebar"]')).toBeNull();
});

/** O app inteiro no roteador de memória, com o WebSocket falso para a mesa. */
async function montarApp(caminho: string) {
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  const history = createMemoryHistory({ initialEntries: [caminho] });
  const roteador = criarRoteador(history);
  render(<App roteador={roteador} />);
  return roteador;
}

test("com sessão, /mesa mostra a sidebar e Escolha um jogo ou crie um novo.", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  try {
    await montarApp("/mesa");
    expect(await screen.findByText("Escolha um jogo ou crie um novo.")).toBeDefined();
    expect(document.querySelector('[data-slot="sidebar"]')).not.toBeNull();
    expect(screen.getByRole("heading", { name: "MEUS JOGOS" })).toBeDefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("VOLTAR AOS JOGOS não existe", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  try {
    await montarApp("/mesa/K7M4Q");
    await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
    expect(screen.queryByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeNull();
    // o SAIR do topo também saiu: só o do pé da sidebar, com a confirmação
    expect(document.querySelector(".organizador-cabecalho button[class*='tecla']")).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("um main só na página", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  try {
    await montarApp("/mesa");
    await screen.findByText("Escolha um jogo ou crie um novo.");
    expect(screen.getAllByRole("main")).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("ir de /mesa a /mesa/X não remonta a sidebar", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  try {
    const roteador = await montarApp("/mesa");
    await screen.findByText("Escolha um jogo ou crie um novo.");
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    expect(sidebar).not.toBeNull();
    await act(() => roteador.navigate({ to: "/mesa/$codigo", params: { codigo: "K7M4Q" } }));
    await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
    expect(document.querySelector('[data-slot="sidebar"]')).toBe(sidebar);
    await act(() => roteador.navigate({ to: "/mesa/$codigo", params: { codigo: "B2C3D" } }));
    await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(2));
    expect(document.querySelector('[data-slot="sidebar"]')).toBe(sidebar);
  } finally {
    vi.unstubAllGlobals();
  }
});

function ComTitulo({ nome }: { nome: string | null }) {
  useTituloDaPagina(nome);
  return <p>mesa</p>;
}

test("o cabeçalho mostra o nome do produto sem mesa e o nome do jogo que a tela informa", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  montarPagina(<ComTitulo nome="Ceia" />);
  expect(await screen.findByRole("heading", { level: 1, name: "Ceia" })).toBeDefined();
});

test("sem nome do jogo (lista ou antes do retrato) o cabeçalho é o nome do produto", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "com", email: "o@x.com" }));
  montarPagina(<ComTitulo nome={null} />);
  expect(await screen.findByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
});

test("sessão carregando mostra a MESA carregando, sem login nem conteúdo", async () => {
  trocarSessaoDaPagina(sessaoFalsa({ tipo: "carregando" }));
  montarPagina(<p>conteúdo</p>);
  expect(await screen.findByText("Carregando…")).toBeDefined();
  expect(screen.queryByText("conteúdo")).toBeNull();
  expect(screen.queryByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeNull();
});
