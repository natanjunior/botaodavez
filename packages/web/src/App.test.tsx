import { createMemoryHistory } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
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

beforeEach(() => sessionStorage.clear());
afterEach(() => trocarSessaoDaPagina(null));

test("rota / mostra o card CÓDIGO DO JOGO", async () => {
  abrir("/");
  expect(await screen.findByRole("heading", { name: "CÓDIGO DO JOGO" })).toBeDefined();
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

test("rota /mesa/<código inválido> avisa e VOLTAR AOS JOGOS leva a /mesa", async () => {
  const com: EstadoSessao = { tipo: "com", email: "organizador@exemplo.com" };
  trocarSessaoDaPagina({ ...SEM_SESSAO, estado: () => com });
  const roteador = criarRoteador(createMemoryHistory({ initialEntries: ["/mesa/abc"] }));
  render(<App roteador={roteador} />);
  expect(await screen.findByText("Não achamos esse jogo.")).toBeDefined();
  screen.getByRole("button", { name: "VOLTAR AOS JOGOS" }).click();
  await waitFor(() => expect(roteador.state.location.pathname).toBe("/mesa"));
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

test("rota que falha ao carregar mostra o aviso de atualizar", async () => {
  // um pedaço preguiçoso que sumiu: o `import()` rejeita com um erro genérico (não é o "module not
  // found" do navegador, então o `lazyRouteComponent` não recarrega a página) e chega ao
  // `errorComponent` da raiz. Módulos novos para o `import()` da rota ainda não ter carregado.
  vi.resetModules();
  vi.doMock("./telao/rotaTelao.tsx", () => Promise.reject(new Error("chunk sumiu")));
  const erro = vi.spyOn(console, "error").mockImplementation(() => {});
  const novas = {
    rotas: await import("./rotas.tsx"),
    app: await import("./App.tsx"),
    abas: await import("./aparelho/abas.ts"),
    versao: await import("./aparelho/versao.ts"),
  };
  try {
    render(
      <novas.app.App
        roteador={novas.rotas.criarRoteador(
          createMemoryHistory({ initialEntries: [`/t/K7M4Q#${SEGREDO}`] }),
        )}
      />,
    );
    expect(
      await screen.findByText("Atualize o app para continuar jogando.", {
        selector: ".aviso-texto",
      }),
    ).toBeDefined();
    // sem versão esperando, a ATUALIZAR recarrega a página (o SW serve o index.html novo)
    expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
    expect(sessionStorage.length).toBe(0);
  } finally {
    cleanup();
    novas.abas.__zerarAbas();
    novas.versao.__zerarVersao();
    erro.mockRestore();
    vi.doUnmock("./telao/rotaTelao.tsx");
    vi.resetModules();
  }
});

test("erro de programa ao desenhar uma rota mostra o erro com RECARREGAR, sem marcar o app quebrado", async () => {
  // não é um pedaço que sumiu: o código carregou e lançou ao desenhar. "Atualize o app" mentiria,
  // e o app quebrado acenderia o ATUALIZE O APP nas outras telas da página
  vi.resetModules();
  vi.doMock("./jogador/TelaInicio.tsx", () => ({
    TelaInicio: () => {
      throw new Error("bug ao desenhar");
    },
  }));
  const erro = vi.spyOn(console, "error").mockImplementation(() => {});
  const novas = {
    rotas: await import("./rotas.tsx"),
    app: await import("./App.tsx"),
    abas: await import("./aparelho/abas.ts"),
    versao: await import("./aparelho/versao.ts"),
    aviso: await import("./aparelho/AvisoVersao.tsx"),
  };
  try {
    render(
      <novas.app.App
        roteador={novas.rotas.criarRoteador(createMemoryHistory({ initialEntries: ["/"] }))}
      />,
    );
    expect(
      await screen.findByText("Algo deu errado. Recarrega a página.", { selector: ".aviso-texto" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "RECARREGAR" })).toBeDefined();
    expect(screen.queryByText("Atualize o app para continuar jogando.")).toBeNull();
    expect(screen.queryByRole("button", { name: "ATUALIZAR" })).toBeNull();
    // o app não ficou marcado quebrado: o AvisoVersao de outra tela da página segue calado
    cleanup();
    const { container } = render(
      <novas.aviso.AvisoVersao livre semRodada precisaAtualizar={false} />,
    );
    expect(container.textContent).toBe("");
  } finally {
    cleanup();
    novas.abas.__zerarAbas();
    novas.versao.__zerarVersao();
    erro.mockRestore();
    vi.doUnmock("./jogador/TelaInicio.tsx");
    vi.resetModules();
  }
});
