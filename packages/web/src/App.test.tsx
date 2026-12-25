import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App.tsx";
import { criarRoteador } from "./rotas.tsx";

function abrir(endereco: string) {
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: [endereco] }))} />);
}

test("rota / mostra ENTRAR NO JOGO", async () => {
  abrir("/");
  expect(await screen.findByRole("heading", { name: "ENTRAR NO JOGO" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
});

test.each([
  ["/mesa", "Mesa"],
  ["/mesa/K7M4Q", "Mesa K7M4Q"],
  ["/t/K7M4Q", "Telão K7M4Q"],
])("rota %s mostra %s", async (endereco, titulo) => {
  abrir(endereco);
  expect(await screen.findByRole("heading", { name: titulo })).toBeDefined();
});
