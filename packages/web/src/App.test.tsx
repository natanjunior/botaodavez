import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App.tsx";
import type { EstadoSessao, Sessao } from "./organizador/sessao.ts";
import { trocarSessaoDaPagina } from "./organizador/sessaoDaPagina.ts";
import { criarRoteador } from "./rotas.tsx";
import { WebSocketFalso } from "./teste/WebSocketFalso.ts";

function abrir(endereco: string) {
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: [endereco] }))} />);
}

/** Ninguém entrou neste aparelho. O estado é sempre o mesmo objeto, como pede o `useSyncExternalStore`. */
const SEM: EstadoSessao = { tipo: "sem" };
const SEM_SESSAO: Sessao = {
  entrar: async () => "credenciais",
  sair: async () => {},
  jwt: async () => null,
  renovar: async () => null,
  estado: () => SEM,
  assinar: () => () => {},
};

afterEach(() => trocarSessaoDaPagina(null));

test("rota / mostra ENTRAR NO JOGO", async () => {
  abrir("/");
  expect(await screen.findByRole("heading", { name: "ENTRAR NO JOGO" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
});

test("rota /K7M4Q mostra a tela de carregamento do jogo", async () => {
  // sem isto, o WebSocket do jsdom tentaria localhost:3000 e reconectaria sem parar
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  try {
    abrir("/K7M4Q");
    expect(await screen.findByText("Carregando…")).toBeDefined();
    expect(screen.queryByRole("heading", { level: 1, name: "Jogo K7M4Q" })).toBeNull();
    await waitFor(() => expect(WebSocketFalso.ultima().url).toContain("/ws/K7M4Q"));
  } finally {
    vi.unstubAllGlobals();
  }
});

test("rota /mesa sem sessão mostra ENTRAR COMO ORGANIZADOR", async () => {
  trocarSessaoDaPagina(SEM_SESSAO);
  abrir("/mesa");
  expect(await screen.findByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeDefined();
});

test("rota /mesa/K7M4Q sem sessão mostra o login", async () => {
  trocarSessaoDaPagina(SEM_SESSAO);
  abrir("/mesa/K7M4Q");
  expect(await screen.findByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeDefined();
  expect(screen.queryByText("K7M4Q")).toBeNull();
});

test("rota /t/K7M4Q sem segredo mostra o link inválido", async () => {
  abrir("/t/K7M4Q");
  expect(
    await screen.findByText("Esse link de telão não vale mais. Peça o link novo na mesa."),
  ).toBeDefined();
});

const SEGREDO = "abcdefghijklmnopqrstuv"; // 22 caracteres base64url

test("rota /t/K7M4Q#<segredo válido> abre o telão com o segredo do roteador", async () => {
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  try {
    abrir(`/t/K7M4Q#${SEGREDO}`);
    await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
    const ws = WebSocketFalso.ultima();
    expect(ws.url).toContain("/ws/K7M4Q");
    ws.abrir();
    await waitFor(() => expect(ws.enviadas).toHaveLength(1));
    expect(JSON.parse(ws.enviadas[0] ?? "{}")).toEqual({
      tipo: "ola",
      papel: "telao",
      segredo: SEGREDO,
    });
    expect(WebSocketFalso.instancias).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("rota /t/<código inválido> mostra o link inválido sem abrir o socket", async () => {
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  try {
    abrir(`/t/abc#${SEGREDO}`);
    expect(
      await screen.findByText("Esse link de telão não vale mais. Peça o link novo na mesa."),
    ).toBeDefined();
    expect(WebSocketFalso.instancias).toHaveLength(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("rota /t/k7m4q#<segredo> vai para o código certo mantendo o segredo", async () => {
  WebSocketFalso.instancias = [];
  vi.stubGlobal("WebSocket", WebSocketFalso);
  try {
    const roteador = criarRoteador(
      createMemoryHistory({ initialEntries: [`/t/k7m4q#${SEGREDO}`] }),
    );
    render(<App roteador={roteador} />);
    await waitFor(() => expect(roteador.state.location.pathname).toBe("/t/K7M4Q"));
    expect(roteador.state.location.hash).toBe(SEGREDO);
    await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
    expect(WebSocketFalso.ultima().url).toContain("/ws/K7M4Q");
  } finally {
    vi.unstubAllGlobals();
  }
});
