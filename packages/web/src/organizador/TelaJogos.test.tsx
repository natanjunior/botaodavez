import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import type { ApiJogos, JogoDaLista, RespostaApi } from "./api.ts";
import { TelaJogos } from "./TelaJogos.tsx";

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

function montar() {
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
  const aoAbrir = vi.fn();
  render(<TelaJogos api={api} aoAbrir={aoAbrir} />);
  return { listar, criar, apagar, aoAbrir, usuario: userEvent.setup() };
}

function jogo(p: Partial<JogoDaLista> = {}): JogoDaLista {
  return {
    codigo: "K7M4Q",
    nome: "Natal 2026",
    encerrado: false,
    rodadas: 40,
    criadoEm: 1,
    ...p,
  };
}
const VO = jogo({ codigo: "B3CDF", nome: "Aniversário da vó", rodadas: 1 });

const ok = <T,>(valor: T) => ({ ok: true, valor }) as const;
const erro = <E extends string>(e: E) => ({ ok: false, erro: e }) as const;
const tecla = (name: string) => screen.getByRole("button", { name });
const lixeira = () => tecla("Apagar Natal 2026");
const invólucro = () => screen.getByRole("group", { name: "JOGOS" });
const janela = () => screen.queryByRole("alertdialog");

async function comJogos(...jogos: JogoDaLista[]) {
  const tela = montar();
  await tela.listar.responder(ok(jogos));
  return tela;
}

/** Abre a janela da lixeira, digita e toca em APAGAR. */
async function confirmar(usuario: ReturnType<typeof userEvent.setup>, texto: string) {
  await usuario.click(lixeira());
  await usuario.type(screen.getByLabelText("Nome ou código do jogo"), texto);
  await usuario.click(tecla("APAGAR"));
}

const linhas = () => within(screen.getByRole("list", { name: "JOGOS" })).getAllByRole("listitem");

test("o título JOGOS é o h1 da tela", async () => {
  await montar();
  expect(screen.getByRole("heading", { level: 1, name: "JOGOS" })).toBeDefined();
});

test("NOVO JOGO fica na linha do título", async () => {
  await comJogos();
  const titulo = screen.getByRole("heading", { name: "JOGOS" });
  const novo = tecla("NOVO JOGO");
  expect(titulo.parentElement).toBe(novo.parentElement);
  expect(novo.classList.contains("tecla-laranja")).toBe(true);
  expect(novo.classList.contains("tecla-m")).toBe(true);
});

test('CEN-04 · cada linha tem o nome, "CÓDIGO · N rodadas", o estado com ícone, ABRIR e a lixeira', async () => {
  const { usuario, aoAbrir } = await comJogos(
    VO,
    jogo({ codigo: "H9JKM", nome: "Réveillon", rodadas: 0 }),
    jogo({ encerrado: true, rodadas: 12 }),
  );
  const [vo, reveillon, natal] = linhas() as [HTMLElement, HTMLElement, HTMLElement];
  expect(within(vo).getByText("Aniversário da vó")).toBeDefined();
  expect(within(vo).getByText("B3CDF · 1 rodada")).toBeDefined();
  expect(within(reveillon).getByText("H9JKM · 0 rodadas")).toBeDefined();
  expect(within(natal).getByText("K7M4Q · 12 rodadas")).toBeDefined();
  expect(within(vo).getByText("ABERTO").querySelector("svg")).not.toBeNull();
  expect(within(natal).getByText("ENCERRADO").querySelector("svg")).not.toBeNull();
  for (const t of within(vo).getAllByRole("button")) {
    expect(t.classList.contains("tecla-cinza-clara")).toBe(true);
  }
  expect(within(vo).getByRole("button", { name: "Apagar Aniversário da vó" })).toBeDefined();

  await usuario.click(within(vo).getByRole("button", { name: "ABRIR Aniversário da vó" }));
  expect(aoAbrir).toHaveBeenCalledWith("B3CDF");
});

test("abertos antes dos encerrados", async () => {
  await comJogos(jogo({ encerrado: true }), VO, jogo({ codigo: "H9JKM", nome: "Réveillon" }));
  expect(linhas().map((l) => l.querySelector(".jogos-nome")?.textContent)).toEqual([
    "Aniversário da vó",
    "Réveillon",
    "Natal 2026",
  ]);
});

test("cada ABRIR diz o nome do jogo ao leitor de tela", async () => {
  await comJogos(VO, jogo({ encerrado: true, rodadas: 12 }));
  const nomes = screen
    .getAllByRole("button", { name: /^ABRIR / })
    .map((tecla) => tecla.getAttribute("aria-label"));
  expect(nomes).toEqual(["ABRIR Aniversário da vó", "ABRIR Natal 2026"]);
  // O texto na tela continua só ABRIR.
  expect(screen.getAllByText("ABRIR", { exact: true })).toHaveLength(2);
});

test("carregando e vazia pelo DisplayLista", async () => {
  const { listar } = montar();
  expect(screen.getByText("Carregando…")).toBeDefined();
  expect(screen.queryByText(/Nenhum jogo ainda/)).toBeNull();

  await listar.responder(ok([]));
  expect(screen.queryByText("Carregando…")).toBeNull();
  expect(screen.getByText("Nenhum jogo ainda. Toque em NOVO JOGO para começar.")).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("CEN-02 · NOVO JOGO abre a mesa e não cria dois com clique duplo", async () => {
  const { usuario, listar, criar, aoAbrir } = await comJogos();
  await usuario.dblClick(tecla("NOVO JOGO"));
  expect(criar.chamar).toHaveBeenCalledTimes(1);
  expect(tecla("NOVO JOGO").getAttribute("aria-busy")).toBe("true");
  expect(aoAbrir).not.toHaveBeenCalled();

  await criar.responder(ok({ codigo: "K7M4Q", nome: "Jogo de 24/12" }));
  expect(aoAbrir).toHaveBeenCalledExactlyOnceWith("K7M4Q");
  expect(listar.chamar).toHaveBeenCalledTimes(2);
});

test("NOVO JOGO que falha mostra o aviso e deixa tocar de novo", async () => {
  const { usuario, criar, aoAbrir } = await comJogos();
  await usuario.click(tecla("NOVO JOGO"));
  await criar.responder(erro("semCodigo"));
  expect(screen.getByText("Não deu para criar o jogo agora. Tenta de novo.")).toBeDefined();
  expect(tecla("NOVO JOGO").getAttribute("aria-busy")).toBeNull();
  expect(aoAbrir).not.toHaveBeenCalled();
  await usuario.click(tecla("NOVO JOGO"));
  expect(criar.chamar).toHaveBeenCalledTimes(2);
});

describe("CEN-55 · apagar com o nome e com o código", () => {
  test.each(["natal 2026", "k7m4q"])("digitando %s", async (texto) => {
    const { usuario, apagar } = await comJogos(jogo());
    await usuario.click(lixeira());
    expect(screen.getByRole("alertdialog", { name: "Apagar o Natal 2026?" })).toBeDefined();
    await usuario.type(screen.getByLabelText("Nome ou código do jogo"), texto);
    await usuario.click(tecla("APAGAR"));
    expect(apagar.chamar).toHaveBeenCalledExactlyOnceWith("K7M4Q", texto);
    expect(janela()).toBeNull();
  });
});

test("texto errado deixa APAGAR travada", async () => {
  const { usuario, apagar } = await comJogos(jogo());
  await confirmar(usuario, "Natal");
  expect(tecla("APAGAR").getAttribute("aria-disabled")).toBe("true");
  expect(apagar.chamar).not.toHaveBeenCalled();
  expect(janela()).not.toBeNull();
});

test.each([
  [40, "Isso apaga as 40 rodadas para sempre."],
  [1, "Isso apaga a única rodada para sempre."],
  [0, "Esse jogo ainda não tem rodadas. Ele some para sempre."],
])(
  "apagar pede a confirmação digitada com o texto da main (%i rodadas)",
  async (rodadas, texto) => {
    const { usuario } = await comJogos(jogo({ rodadas }));
    await usuario.click(lixeira());
    expect(within(screen.getByRole("alertdialog")).getByText(texto)).toBeDefined();
  },
);

test("lixeira carregando entre o APAGAR e a resposta", async () => {
  const { usuario, apagar, listar } = await comJogos(jogo(), VO);
  await confirmar(usuario, "K7M4Q");
  expect(lixeira().getAttribute("aria-busy")).toBe("true");
  expect(tecla("Apagar Aniversário da vó").getAttribute("aria-busy")).toBeNull();
  await usuario.click(lixeira());
  expect(janela()).toBeNull();

  await apagar.responder(ok(null));
  expect(screen.queryByText("Natal 2026")).toBeNull();
  expect(screen.getByText("Aniversário da vó")).toBeDefined();
  expect(listar.chamar).toHaveBeenCalledTimes(2);
});

test("404 só tira a linha", async () => {
  // O 404 (já apagado em outra aba) chega da API como `ok` (Task 4).
  const { usuario, apagar, listar } = await comJogos(jogo());
  await confirmar(usuario, "K7M4Q");
  await apagar.responder(ok(null));
  expect(screen.queryByText("Natal 2026")).toBeNull();
  await listar.responder(ok([]));
  expect(screen.getByText(/Nenhum jogo ainda/)).toBeDefined();
  expect(screen.queryByText("Algo deu errado. Tenta de novo.")).toBeNull();
});

test("422 mostra o aviso e relê", async () => {
  const { usuario, apagar, listar } = await comJogos(jogo());
  await confirmar(usuario, "Natal 2026");
  await apagar.responder(erro("confirmacao"));
  expect(listar.chamar).toHaveBeenCalledTimes(2);
  await listar.responder(ok([jogo({ nome: "Ceia" })]));
  expect(screen.getByText("O nome desse jogo mudou. Confira e tente de novo.")).toBeDefined();
  expect(tecla("Apagar Ceia").getAttribute("aria-busy")).toBeNull();
});

test("outro erro ao apagar mostra o aviso e destrava a lixeira", async () => {
  const { usuario, apagar } = await comJogos(jogo());
  await confirmar(usuario, "K7M4Q");
  await apagar.responder(erro("limite"));
  expect(screen.getByText("Muitos pedidos seguidos. Espera um pouco.")).toBeDefined();
  expect(lixeira().getAttribute("aria-busy")).toBeNull();
});

test("foco na lista depois de apagar", async () => {
  const { usuario, apagar } = await comJogos(jogo(), VO);
  await confirmar(usuario, "K7M4Q");
  await waitFor(() => expect(document.activeElement).toBe(lixeira()));
  await apagar.responder(ok(null));
  expect(document.activeElement).toBe(invólucro());
});

test("apagar não tira o foco de quem já foi para outra tecla", async () => {
  const { usuario, apagar } = await comJogos(jogo(), VO);
  await confirmar(usuario, "K7M4Q");
  await waitFor(() => expect(document.activeElement).toBe(lixeira()));
  tecla("NOVO JOGO").focus();
  await apagar.responder(ok(null));
  expect(document.activeElement).toBe(tecla("NOVO JOGO"));
});

test("bancoIndisponivel mostra o texto do banco em pausa", async () => {
  const { listar } = montar();
  await listar.responder(erro("bancoIndisponivel"));
  expect(
    screen.getByText("O banco está em pausa. Reative o projeto no Supabase e tente de novo."),
  ).toBeDefined();
  expect(screen.queryByText("Carregando…")).toBeNull();
  expect(screen.queryByText(/Nenhum jogo ainda/)).toBeNull();
});

test("jwt com prazo estourado é outro e mostra o aviso", async () => {
  const { listar } = montar();
  await listar.responder(erro("outro"));
  expect(screen.getByText("Algo deu errado. Tenta de novo.")).toBeDefined();
  expect(screen.queryByText("Carregando…")).toBeNull();
});

test("semSessao não mostra aviso: o portão troca pelo login", async () => {
  const { listar } = montar();
  await listar.responder(erro("semSessao"));
  expect(screen.queryByText("Algo deu errado. Tenta de novo.")).toBeNull();
  expect(screen.getByText("Carregando…")).toBeDefined();
});

test("a lista de jogos mostra o aviso de versão nova com ATUALIZAR", async () => {
  marcarVersaoNova();
  await comJogos(VO);
  expect(
    screen.getByText("Tem versão nova do Botão da Vez.", { selector: ".aviso-texto" }),
  ).toBeDefined();
  expect(tecla("ATUALIZAR")).toBeDefined();
});

const TEXTO_T11 =
  "Confere a internet deste computador. O jogo volta sozinho quando a internet voltar.";
const t11 = () => screen.queryByRole("region", { name: "SEM CONEXÃO" });

function ligarRede(valor: boolean) {
  act(() => {
    Object.defineProperty(navigator, "onLine", { value: valor, configurable: true });
    window.dispatchEvent(new Event(valor ? "online" : "offline"));
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "onLine");
});

test("JOGOS com a primeira leitura falhando por rede mostra a T11, e TENTAR AGORA lê de novo", async () => {
  const { usuario, listar } = montar();
  await listar.responder(erro("rede"));
  expect(t11()).not.toBeNull();
  expect(screen.getByText(TEXTO_T11)).toBeDefined();
  expect(screen.queryByRole("button", { name: "NOVO JOGO" })).toBeNull();
  expect(screen.queryByText("Algo deu errado. Tenta de novo.")).toBeNull();

  await usuario.click(tecla("TENTAR AGORA"));
  expect(listar.chamar).toHaveBeenCalledTimes(2);
  expect(tecla("TENTAR AGORA").getAttribute("aria-busy")).toBe("true");
  await listar.responder(erro("rede"));
  expect(t11()).not.toBeNull();
  expect(tecla("TENTAR AGORA").getAttribute("aria-busy")).toBeNull();

  await usuario.click(tecla("TENTAR AGORA"));
  await listar.responder(ok([VO]));
  expect(t11()).toBeNull();
  expect(screen.getByText("Aniversário da vó")).toBeDefined();
});

test("JOGOS offline antes de carregar mostra a T11 e o online lê de novo", async () => {
  ligarRede(false);
  const { listar } = montar();
  expect(t11()).not.toBeNull();
  expect(screen.queryByText("Carregando…")).toBeNull();
  await listar.responder(erro("outro"));
  expect(t11()).not.toBeNull();

  ligarRede(true);
  expect(listar.chamar).toHaveBeenCalledTimes(2);
  await listar.responder(ok([VO]));
  expect(t11()).toBeNull();
  expect(screen.getByText("Aniversário da vó")).toBeDefined();
  expect(screen.queryByText("Algo deu errado. Tenta de novo.")).toBeNull();
});

test("com a lista carregada, uma falha depois continua o aviso de hoje", async () => {
  const { usuario, criar, apagar, listar } = await comJogos(jogo());
  await usuario.click(tecla("NOVO JOGO"));
  await criar.responder(erro("rede"));
  expect(screen.getByText("Algo deu errado. Tenta de novo.")).toBeDefined();
  await confirmar(usuario, "K7M4Q");
  await apagar.responder(ok(null));
  await listar.responder(erro("rede"));
  expect(t11()).toBeNull();
  expect(screen.getByText("Algo deu errado. Tenta de novo.")).toBeDefined();

  ligarRede(false);
  expect(t11()).toBeNull();
  ligarRede(true);
  expect(listar.chamar).toHaveBeenCalledTimes(2);
});
