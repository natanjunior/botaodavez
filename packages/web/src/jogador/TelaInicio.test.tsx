import { createMemoryHistory } from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App.tsx";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { criarRoteador } from "../rotas.tsx";

function definirOnLine(valor: boolean) {
  Object.defineProperty(navigator, "onLine", { value: valor, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "onLine");
});

test("CEN-08 · código em minúsculas destrava e navega para o código normalizado", async () => {
  const usuario = userEvent.setup();
  const roteador = criarRoteador(createMemoryHistory({ initialEntries: ["/"] }));
  render(<App roteador={roteador} />);
  const entrar = await screen.findByRole("button", { name: "ENTRAR" });
  expect(entrar.getAttribute("aria-disabled")).toBe("true");
  const campo = screen.getByRole("textbox", { name: "Código do jogo" });
  await usuario.type(campo, "k7m4");
  expect(entrar.getAttribute("aria-disabled")).toBe("true");
  await usuario.type(campo, "q");
  expect(entrar.getAttribute("aria-disabled")).toBeNull();
  await usuario.click(entrar);
  await waitFor(() => expect(roteador.state.location.pathname).toBe("/K7M4Q"));
});

test("o card CÓDIGO DO JOGO tem o campo e ENTRAR e a barra não tem avatar", async () => {
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: ["/"] }))} />);
  const titulo = await screen.findByRole("heading", { name: "CÓDIGO DO JOGO" });
  const card = titulo.closest("section");
  expect(card).not.toBeNull();
  const noCard = within(card as HTMLElement);
  expect(noCard.getByRole("textbox", { name: "Código do jogo" })).toBeDefined();
  expect(noCard.getByRole("button", { name: "ENTRAR" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Menu de/ })).toBeNull();
});

test("a tela de entrar mostra o aviso de versão nova com ATUALIZAR", async () => {
  marcarVersaoNova();
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: ["/"] }))} />);
  expect(
    await screen.findByText("Tem versão nova do Botão da Vez.", { selector: ".aviso-texto" }),
  ).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

test("a tela do código mostra INSTALAR O APP no pé", async () => {
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: ["/"] }))} />);
  await screen.findByRole("button", { name: "ENTRAR" });
  const evento = Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn() });
  act(() => {
    window.dispatchEvent(evento);
  });
  expect(screen.getByRole("button", { name: "INSTALAR O APP" })).toBeDefined();
});

/** A `/` com um código válido digitado, para só a rede poder travar a ENTRAR. */
async function comCodigo() {
  const usuario = userEvent.setup();
  const roteador = criarRoteador(createMemoryHistory({ initialEntries: ["/"] }));
  render(<App roteador={roteador} />);
  const campo = await screen.findByRole("textbox", { name: "Código do jogo" });
  await usuario.type(campo, "K7M4Q");
  const entrar = screen.getByRole("button", { name: "ENTRAR" });
  return { usuario, roteador, entrar };
}

const avisoSemInternet = () => screen.queryByText("Sem internet", { selector: ".aviso-texto" });

test("a tela de entrar offline mostra Sem internet e ENTRAR travada", async () => {
  definirOnLine(false);
  const { usuario, roteador, entrar } = await comCodigo();
  expect(avisoSemInternet()).not.toBeNull();
  expect(entrar.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Sem internet", { selector: ".tecla-motivo" })).toBeDefined();
  await usuario.click(entrar);
  await usuario.type(screen.getByRole("textbox", { name: "Código do jogo" }), "{Enter}");
  expect(roteador.state.location.pathname).toBe("/");
});

test("volta ao normal no online", async () => {
  definirOnLine(false);
  const { entrar } = await comCodigo();
  act(() => {
    definirOnLine(true);
    window.dispatchEvent(new Event("online"));
  });
  expect(avisoSemInternet()).toBeNull();
  expect(screen.queryByText("Sem internet", { selector: ".tecla-motivo" })).toBeNull();
  expect(entrar.getAttribute("aria-disabled")).toBeNull();
});
