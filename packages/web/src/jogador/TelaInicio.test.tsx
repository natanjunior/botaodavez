import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { App } from "../App.tsx";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { criarRoteador } from "../rotas.tsx";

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

test("a tela de entrar mostra o aviso de versão nova com ATUALIZAR", async () => {
  marcarVersaoNova();
  render(<App roteador={criarRoteador(createMemoryHistory({ initialEntries: ["/"] }))} />);
  expect(
    await screen.findByText("Tem versão nova do Botão da Vez.", { selector: ".aviso-texto" }),
  ).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});
