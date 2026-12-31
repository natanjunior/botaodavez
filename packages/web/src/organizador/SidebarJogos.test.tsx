import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SidebarProvider } from "../componentes/ui/sidebar.tsx";
import { mesaLarga } from "../teste/larguraDaMesa.ts";
import { SidebarJogos } from "./SidebarJogos.tsx";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { trocarSessaoDaPagina } from "./sessaoDaPagina.ts";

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

async function montar(caminho = "/mesa") {
  const raiz = createRootRoute({ component: Outlet });
  const layout = createRoute({
    getParentRoute: () => raiz,
    path: "mesa",
    component: () => (
      <SidebarProvider>
        <SidebarJogos />
        <Outlet />
      </SidebarProvider>
    ),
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
  await waitFor(() => expect(screen.getByRole("link", { name: "JOGOS" })).toBeDefined());
  return { history, roteador, usuario: userEvent.setup() };
}

const jogos = () => screen.getByRole("link", { name: "JOGOS" });
const afundada = () => jogos().classList.contains("tecla-pressionada");

let sessao: Sessao;
beforeEach(() => {
  mesaLarga();
  sessao = sessaoFalsa();
  trocarSessaoDaPagina(sessao);
});
afterEach(() => {
  trocarSessaoDaPagina(null);
  vi.restoreAllMocks();
});

test("a sidebar tem só a tecla JOGOS, o e-mail e SAIR", async () => {
  await montar();
  const sidebar = document.querySelector('[data-slot="sidebar"]') as HTMLElement;
  expect(within(sidebar).getByText("Botão da Vez")).toBeDefined();
  expect(within(sidebar).getByText("o@x.com")).toBeDefined();
  expect(within(sidebar).getAllByRole("link")).toEqual([jogos()]);
  expect(
    within(sidebar)
      .getAllByRole("button")
      .map((t) => t.textContent),
  ).toEqual(["SAIR"]);
  expect(within(sidebar).queryByRole("list")).toBeNull();
  for (const tecla of [jogos(), screen.getByRole("button", { name: "SAIR" })]) {
    expect(tecla.classList.contains("tecla-cinza-clara")).toBe(true);
  }
});

test("JOGOS fica afundada em /mesa e normal dentro de um jogo", async () => {
  const { history, usuario } = await montar("/mesa/K7M4Q");
  expect(afundada()).toBe(false);
  expect(jogos().getAttribute("aria-current")).toBeNull();
  await usuario.click(jogos());
  await waitFor(() => expect(history.location.pathname).toBe("/mesa"));
  await waitFor(() => expect(afundada()).toBe(true));
  expect(jogos().getAttribute("aria-current")).toBe("page");
});

test("N11 · SAIR pede confirmação e só sai no SAIR dela", async () => {
  const { usuario } = await montar();
  await usuario.click(screen.getByRole("button", { name: "SAIR" }));
  const janela = await screen.findByRole("alertdialog");
  expect(within(janela).getByText("Sair da conta neste aparelho?")).toBeDefined();
  expect(
    within(janela).getByText("Os jogos continuam. Para voltar, entre com e-mail e senha."),
  ).toBeDefined();
  expect(sessao.sair).not.toHaveBeenCalled();
  await act(() => usuario.click(within(janela).getByRole("button", { name: "SAIR" })));
  expect(sessao.sair).toHaveBeenCalledTimes(1);
});
