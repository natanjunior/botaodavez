import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { App } from "./App.tsx";
import { criarRoteador } from "./rotas.tsx";
import { WebSocketFalso } from "./teste/WebSocketFalso.ts";

function abrir(endereco: string) {
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: [endereco] }))} />);
}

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

test.each([
  ["/mesa", "Mesa"],
  ["/mesa/K7M4Q", "Mesa K7M4Q"],
  ["/t/K7M4Q", "Telão K7M4Q"],
])("rota %s mostra %s", async (endereco, titulo) => {
  abrir(endereco);
  expect(await screen.findByRole("heading", { name: titulo })).toBeDefined();
});
