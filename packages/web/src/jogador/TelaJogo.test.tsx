import { readFileSync } from "node:fs";
import type { JogadorVisivel, Retrato, RodadaVisivel } from "@bdv/domain";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { guardarPerfil, lerPerfil } from "../aparelho/perfil.ts";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { lerToken } from "../conexao/token.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { esquecerMemorias } from "./memoriaDaPagina.ts";
import { TelaJogo } from "./TelaJogo.tsx";

/** Conta os desenhos das peças da página pelo `Profiler`: o verde só passa pelo card da rodada. */
const desenhos = vi.hoisted(() => ({ barra: 0, cardJogo: 0, cardRodada: 0, lista: 0 }));

vi.mock("./BarraTopo.tsx", async (original) => {
  const real = await original<typeof import("./BarraTopo.tsx")>();
  const { Profiler } = await import("react");
  return {
    ...real,
    BarraTopo(p: Parameters<typeof real.BarraTopo>[0]) {
      return (
        <Profiler
          id="barra"
          onRender={() => {
            desenhos.barra += 1;
          }}
        >
          <real.BarraTopo {...p} />
        </Profiler>
      );
    },
  };
});

vi.mock("./CardJogo.tsx", async (original) => {
  const real = await original<typeof import("./CardJogo.tsx")>();
  const { Profiler } = await import("react");
  return {
    ...real,
    CardJogo(p: Parameters<typeof real.CardJogo>[0]) {
      return (
        <Profiler
          id="cardJogo"
          onRender={() => {
            desenhos.cardJogo += 1;
          }}
        >
          <real.CardJogo {...p} />
        </Profiler>
      );
    },
  };
});

vi.mock("./CardRodada.tsx", async (original) => {
  const real = await original<typeof import("./CardRodada.tsx")>();
  const { Profiler } = await import("react");
  return {
    ...real,
    CardRodada(p: Parameters<typeof real.CardRodada>[0]) {
      return (
        <Profiler
          id="cardRodada"
          onRender={() => {
            desenhos.cardRodada += 1;
          }}
        >
          <real.CardRodada {...p} />
        </Profiler>
      );
    },
  };
});

vi.mock("./ListaJogadores.tsx", async (original) => {
  const real = await original<typeof import("./ListaJogadores.tsx")>();
  const { Profiler } = await import("react");
  return {
    ...real,
    ListaJogadores(p: Parameters<typeof real.ListaJogadores>[0]) {
      return (
        <Profiler
          id="lista"
          onRender={() => {
            desenhos.lista += 1;
          }}
        >
          <real.ListaJogadores {...p} />
        </Profiler>
      );
    },
  };
});

/**
 * O pedaço do painel: `falhas` rejeita as próximas chamadas e `segurar` deixa o `import()` em
 * curso até o teste soltar. O módulo de verdade vem já carregado (o `import()` real é lento no
 * jsdom, Ruling I11-6).
 */
const painel = vi.hoisted(() => ({
  falhas: 0,
  chamadas: 0,
  preCarregados: 0,
  segurar: null as Promise<void> | null,
}));

vi.mock("./carregarPainel.ts", async () => {
  const modulo = await import("./PainelJogador.tsx");
  return {
    async carregarPainel() {
      painel.chamadas += 1;
      if (painel.segurar !== null) await painel.segurar;
      if (painel.falhas > 0) {
        painel.falhas -= 1;
        throw new Error("o pedaço do painel não veio");
      }
      return modulo;
    },
    preCarregarPainel() {
      painel.preCarregados += 1;
    },
  };
});

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const CODIGO = "K7M4Q";
const AMARELO_MS = 1500;
const ERRO_CODIGO = "Não achamos esse jogo. Confere o código?";
const TECLA_OUTRA = "NÃO É VOCÊ? ENTRAR COMO OUTRA PESSOA";

function jogador(
  participacaoId: string,
  nome: string,
  presenca: JogadorVisivel["presenca"] = "online",
): JogadorVisivel {
  return {
    participacaoId,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    presenca,
    vistoPorUltimo: null,
  };
}

const ANA = jogador("ana", "Ana");
const PEDRO = jogador("pedro", "Pedro", "offline");
const MARIA = jogador("maria", "Vó Maria");

function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    publico: "jogador",
    eu: "ana",
    jogadores: [ANA, PEDRO, MARIA],
    pedidos: [],
    escalacao: [],
    bloqueioJogar: null,
    empate: null,
    rodada: null,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

function rodada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return {
    id: "r1",
    numero: 1,
    estado: "emAndamento",
    duracaoAmareloMs: AMARELO_MS,
    escalados: ["ana", "pedro"],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

const ENTRAR: Retrato = { tipo: "entrar", codigo: CODIGO, nomeJogo: "Natal 2026" };

/** A rota `$codigo` de verdade, com o `WebSocketFalso` injetado. */
function montar(endereco = `/${CODIGO}`) {
  const raiz = createRootRoute({ component: Outlet });
  const inicio = createRoute({
    getParentRoute: () => raiz,
    path: "/",
    component: () => <p>INÍCIO</p>,
  });
  const jogo = createRoute({
    getParentRoute: () => raiz,
    path: "$codigo",
    component: function Jogo() {
      const { codigo } = jogo.useParams();
      return (
        <TelaJogo
          codigo={codigo}
          WebSocket={WebSocketFalso as unknown as typeof WebSocket}
          urlServidor="http://localhost:8787"
        />
      );
    },
  });
  const roteador = createRouter({
    routeTree: raiz.addChildren([inicio, jogo]),
    history: createMemoryHistory({ initialEntries: [endereco] }),
  });
  render(<RouterProvider router={roteador} />);
  return { roteador, usuario: userEvent.setup({ advanceTimers: avancarSeFalso }) };
}

function avancarSeFalso(ms: number) {
  if (vi.isFakeTimers()) vi.advanceTimersByTime(ms);
}

async function abrirConexao(quantas = 1): Promise<WebSocketFalso> {
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(quantas));
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  return ws;
}

let versao = 0;
function receber(ws: WebSocketFalso, retrato: Retrato) {
  versao += 1;
  act(() => ws.receber({ tipo: "retrato", carga: "A", versao, gravacao: null, retrato }));
}

/** Monta, abre a conexão e entrega o primeiro retrato `jogo`, ainda com o relógio de verdade. */
async function noJogo(retrato: Retrato = retratoJogo()) {
  const montado = montar();
  const ws = await abrirConexao();
  receber(ws, retrato);
  await screen.findByRole("heading", { name: "Natal 2026" });
  return { ...montado, ws };
}

/** Daqui em diante, o relógio da rodada é falso. */
function relogioFalso() {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
}

function ateOVerde() {
  act(() => {
    vi.advanceTimersByTime(AMARELO_MS);
  });
  act(() => {
    vi.advanceTimersToNextFrame();
  });
}

function botaoDaRodada(): HTMLButtonElement {
  const botao = document.querySelector<HTMLButtonElement>("button.botao-rodada");
  if (botao === null) throw new Error("sem botão da rodada");
  return botao;
}

/** Um `pointerdown` no botão da rodada, com o carimbo `instante`. */
function apertar(instante: number) {
  const botao = botaoDaRodada();
  const evento = createEvent.pointerDown(botao, { button: 0 });
  Object.defineProperty(evento, "timeStamp", { value: instante });
  fireEvent(botao, evento);
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

/** `TextoFixo` desenha as duas opções; a que vale é a sem `aria-hidden`. */
function visivel(texto: string): boolean {
  return screen.getAllByText(texto).some((e) => e.getAttribute("aria-hidden") === null);
}

/** Depois de `a` no documento. */
function depoisDe(a: Node, b: Node): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

const avatar = () => screen.getByRole("button", { name: "Menu de Ana" });

/** Toca o avatar e espera o painel abrir. */
async function abrirMenu(usuario: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await usuario.click(avatar());
  return await screen.findByRole("dialog");
}

/** A tecla trava com o motivo logo abaixo, ligado a ela pelo `aria-describedby`. */
function travadaCom(botao: HTMLElement, motivo: string) {
  expect(botao.getAttribute("aria-disabled")).toBe("true");
  const ids = botao.getAttribute("aria-describedby")?.split(" ") ?? [];
  expect(ids.map((id) => document.getElementById(id)?.textContent)).toContain(motivo);
}

beforeEach(() => {
  localStorage.clear();
  esquecerMemorias();
  WebSocketFalso.instancias = [];
  desenhos.barra = 0;
  desenhos.cardJogo = 0;
  desenhos.cardRodada = 0;
  desenhos.lista = 0;
  painel.falhas = 0;
  painel.chamadas = 0;
  painel.preCarregados = 0;
  painel.segurar = null;
  // o jsdom não desenha em canvas (o confete do resultado)
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  esquecerMemorias();
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(navigator, "wakeLock");
});

test("código em minúsculas abre o normalizado; inválido mostra o erro sem conectar", async () => {
  const { roteador } = montar("/k7m4q");
  await waitFor(() => expect(roteador.state.location.pathname).toBe(`/${CODIGO}`));
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  expect(WebSocketFalso.ultima().url).toContain(`/ws/${CODIGO}`);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(screen.getByText("Carregando…")).toBeDefined();
});

test("código inválido mostra o formulário com o erro e não conecta", async () => {
  const { roteador, usuario } = montar("/abc");
  expect(await screen.findByText(ERRO_CODIGO)).toBeDefined();
  expect(WebSocketFalso.instancias).toHaveLength(0);
  const campo = screen.getByRole("textbox", { name: "Código do jogo" });
  await usuario.clear(campo);
  await usuario.type(campo, "k7m4q");
  await usuario.click(screen.getByRole("button", { name: "ENTRAR" }));
  await waitFor(() => expect(roteador.state.location.pathname).toBe(`/${CODIGO}`));
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
});

test("CEN-16 · outra pessoa troca o token, apaga o perfil e reabre", async () => {
  const tokenAntigo = lerToken();
  guardarPerfil({ nome: "Pedro", avatar: { estilo: "fun-emoji", semente: "Cocada" } });
  const { usuario } = montar();
  const ws = await abrirConexao();
  expect(ws.enviadas[0]).toContain(tokenAntigo);
  receber(ws, { tipo: "fora", motivo: "saiu", codigo: CODIGO, nomeJogo: "Natal 2026" });
  const campo = await screen.findByRole<HTMLInputElement>("textbox", { name: "NOME" });
  expect(campo.value).toBe("Pedro");

  await usuario.click(screen.getByRole("button", { name: TECLA_OUTRA }));
  await usuario.click(screen.getByRole("button", { name: "TROCAR" }));

  const tokenNovo = localStorage.getItem("bdv:token");
  expect(tokenNovo).not.toBe(tokenAntigo);
  expect(lerPerfil()).toBeNull();
  const novo = await abrirConexao(2);
  expect(novo.enviadas[0]).toContain(tokenNovo);
  receber(novo, ENTRAR);
  const limpo = await screen.findByRole<HTMLInputElement>("textbox", { name: "NOME" });
  expect(limpo.value).toBe("");
  expect(screen.queryByRole("button", { name: TECLA_OUTRA })).toBeNull();
});

test("recusa jogoEncerrado na tela de entrar mostra o formulário com Não achamos esse jogo", async () => {
  const { usuario } = montar();
  const ws = await abrirConexao();
  receber(ws, ENTRAR);
  await usuario.type(await screen.findByRole("textbox", { name: "NOME" }), "Ana");
  await usuario.click(screen.getByRole("button", { name: "ENTRAR" }));
  expect(ws.enviadas.at(-1)).toContain("pedirEntrada");
  act(() => ws.receber({ tipo: "recusa", recusa: { codigo: "jogoEncerrado" } }));
  expect(await screen.findByText(ERRO_CODIGO)).toBeDefined();
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Código do jogo" }).value).toBe(
    CODIGO,
  );
  // o mesmo código de novo reabre a conexão
  await usuario.click(screen.getByRole("button", { name: "ENTRAR" }));
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(2));
  expect(screen.queryByText(ERRO_CODIGO)).toBeNull();
});

test("retrato entrar mostra a tela de entrar com o código do jogo", async () => {
  montar();
  const ws = await abrirConexao();
  receber(ws, ENTRAR);
  expect(await screen.findByRole("heading", { name: `ENTRAR NO JOGO · ${CODIGO}` })).toBeDefined();
  expect(screen.getByRole("textbox", { name: "NOME" })).toBeDefined();
});

test("CEN-06 · aguardando mostra a barra sem avatar, o card do jogo e o aviso com meu nome", async () => {
  montar();
  const ws = await abrirConexao();
  receber(ws, {
    tipo: "aguardando",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    nome: "Ana",
    avatar: { estilo: "fun-emoji", semente: "Ana" },
  });
  expect(await screen.findByText("Aguardando o organizador aceitar…")).toBeDefined();
  expect(screen.getByText("Ana")).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.getByRole("heading", { name: "Natal 2026" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Menu de/ })).toBeNull();
});

test.each([4404, 4410])(
  "CEN-09 · fechamento %i mostra o formulário com o código e o erro (CEN-11)",
  async (codigo) => {
    montar();
    const ws = await abrirConexao();
    receber(ws, retratoJogo());
    act(() => ws.fecharDoServidor(codigo));
    expect(await screen.findByText(ERRO_CODIGO)).toBeDefined();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Código do jogo" }).value).toBe(
      CODIGO,
    );
  },
);

test("4400 mostra o erro de programa com RECARREGAR", async () => {
  montar();
  const ws = await abrirConexao();
  act(() => ws.fecharDoServidor(4400));
  expect(await screen.findByText("Algo deu errado. Recarrega a página.")).toBeDefined();
  expect(screen.getByRole("button", { name: "RECARREGAR" })).toBeDefined();
});

// ── A montagem da página do jogo (spec R1 §7.4) ──

/** As peças de cima para baixo dentro do `main`, pelo nome; o resto não conta. */
function pecasDaPagina(): string[] {
  const main = document.querySelector("main.jogador");
  if (main === null) throw new Error("sem main");
  const nomes: [string, string][] = [
    ["barra-topo", "barra"],
    ["card-jogo", "card do jogo"],
    ["card-rodada", "card da rodada"],
    ["jogador-lista", "jogadores"],
  ];
  return [...main.children].flatMap((filho) =>
    nomes.filter(([classe]) => filho.classList.contains(classe)).map(([, nome]) => nome),
  );
}

test("a ordem da página é barra, card do jogo, card da rodada, jogadores", async () => {
  await noJogo();
  expect(painel.preCarregados).toBe(1);
  expect(pecasDaPagina()).toEqual(["barra", "card do jogo", "card da rodada", "jogadores"]);
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Menu de Ana" })).toBeDefined();
  expect(screen.getByRole("heading", { name: "PRÓXIMA RODADA" })).toBeDefined();
  // nada mais: TROCAR NOME, SAIR e INSTALAR moram no painel
  expect(screen.queryByRole("button", { name: "TROCAR NOME" })).toBeNull();
  expect(screen.queryByRole("button", { name: "SAIR DO JOGO" })).toBeNull();
  expect(screen.queryByRole("button", { name: "DESLIGAR SOM" })).toBeNull();
  // na rodada e no resultado, a mesma ordem
  const ws = WebSocketFalso.ultima();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(pecasDaPagina()).toEqual(["barra", "card do jogo", "card da rodada", "jogadores"]);
});

test("J-12 · a página do jogo não puxa para recarregar", async () => {
  await noJogo();
  expect(document.querySelector("main.jogador")?.classList.contains("jogo")).toBe(true);
  // o jsdom não aplica o CSS importado: a regra é conferida no arquivo (Ruling I9-1)
  const css = readFileSync("src/jogador/jogador.css", "utf8");
  expect(css).toMatch(/\.jogador\.jogo\s*\{[^}]*overscroll-behavior-y:\s*none/);
});

test("minha luz ONLINE com a conexão aberta; RECONECTANDO na luz quando cai", async () => {
  const { ws } = await noJogo();
  expect(visivel("ONLINE")).toBe(true);
  expect(visivel("RECONECTANDO")).toBe(false);
  act(() => ws.fecharDoServidor(1006));
  expect(visivel("RECONECTANDO")).toBe(true);
  expect(visivel("ONLINE")).toBe(false);
  // o aviso "Reconectando…" de cima saiu: o estado mora na luz do card do jogo
  expect(screen.queryByText("Reconectando…")).toBeNull();
});

test("reconectando não põe nada acima do botão", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  const acima = () => {
    const todos = [...document.body.querySelectorAll("*")];
    const indice = todos.indexOf(botaoDaRodada());
    return { indice, elementos: todos.slice(0, indice) };
  };
  const antes = acima();
  expect(antes.indice).toBeGreaterThan(0);
  act(() => ws.fecharDoServidor(1006));
  expect(visivel("RECONECTANDO")).toBe(true);
  const depois = acima();
  expect(depois.indice).toBe(antes.indice);
  expect(depois.elementos.every((e, i) => e === antes.elementos[i])).toBe(true);
});

test("a barra mostra o meu avatar e o Som do painel guarda a escolha", async () => {
  const { usuario } = await noJogo();
  const tecla = avatar();
  expect(tecla.getAttribute("aria-haspopup")).toBe("dialog");
  expect(tecla.getAttribute("aria-expanded")).toBe("false");
  const menu = await abrirMenu(usuario);
  expect(within(menu).getByRole("heading", { name: "Ana" })).toBeDefined();
  await usuario.click(within(menu).getByRole("button", { name: "DESLIGAR SOM" }));
  expect(within(menu).getByRole("button", { name: "LIGAR SOM" })).toBeDefined();
  expect(localStorage.getItem("bdv:mudo")).toBe("1");
});

test("CEN-18 · sala lista os jogadores com o sinal de presença e me destaca", async () => {
  await noJogo();
  const lista = screen.getByRole("list", { name: "JOGADORES" });
  const linhas = within(lista).getAllByRole("listitem");
  expect(linhas.map((l) => l.textContent)).toEqual(["AnaOnline", "PedroOffline", "Vó MariaOnline"]);
  expect(linhas[0]?.className).toContain("lista-destaque");
  expect(linhas[1]?.className).not.toContain("lista-destaque");
});

test("último vencedor aparece na sala", async () => {
  const { ws } = await noJogo();
  expect(screen.getByText("Ninguém venceu ainda")).toBeDefined();
  receber(
    ws,
    retratoJogo({
      ultimosVencedores: [
        { participacaoId: "pedro", nome: "Pedro", avatar: PEDRO.avatar, ms: 312 },
      ],
    }),
  );
  const lista = screen.getByRole("list", { name: "ÚLTIMO VENCEDOR" });
  expect(within(lista).getByText("Pedro")).toBeDefined();
  expect(lista.textContent).toContain("0,312");
});

test("CEN-21 · escalado vê VOCÊ FOI ESCALADO! e o foco vai para o botão", async () => {
  const { ws } = await noJogo();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"] }));
  expect(screen.getByText("VOCÊ FOI ESCALADO!")).toBeDefined();
  const botao = screen.getByRole("button", { name: "JÁ VAI COMEÇAR" });
  expect(document.activeElement).toBe(botao);
});

test("CEN-17 · espectador vê o confronto com quem já respondeu, sem RIVAIS", async () => {
  const { ws } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"] }),
    }),
  );
  const confronto = screen.getByRole("list", { name: "Pedro × Vó Maria" });
  expect(
    within(confronto)
      .getAllByRole("listitem")
      .map((l) => l.textContent),
  ).toEqual(["PedroAguardando", "Vó MariaAguardando"]);
  expect(botaoDaRodada().getAttribute("aria-disabled")).toBe("true");
  expect(screen.queryByRole("list", { name: "RIVAIS" })).toBeNull();
  // JOGADORES continua, só com a presença (DJ-13)
  expect(screen.getByRole("list", { name: "JOGADORES" })).toBeDefined();
});

test("CEN-30 · assistindo mostra Já apertou e Aguardando, sem tempo", async () => {
  const { ws } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"], respondeu: ["pedro"] }),
    }),
  );
  const confronto = screen.getByRole("list", { name: "Pedro × Vó Maria" });
  expect(
    within(confronto)
      .getAllByRole("listitem")
      .map((l) => l.textContent),
  ).toEqual(["PedroJá apertou", "Vó MariaAguardando"]);
  // nenhum tempo dos outros durante a rodada (D-26)
  expect(confronto.textContent).not.toMatch(/\d,\d{3}/);
  // e a lista JOGADORES nunca vira a ordem de chegada (DJ-13)
  const jogadores = screen.getByRole("list", { name: "JOGADORES" });
  expect(
    within(jogadores)
      .getAllByRole("listitem")
      .map((l) => l.textContent),
  ).toEqual(["AnaOnline", "PedroOffline", "Vó MariaOnline"]);
});

test("ocultar suspende e mostrar retoma a conexão", async () => {
  const { ws } = await noJogo();
  mudarVisibilidade("hidden");
  expect(ws.readyState).toBe(WebSocketFalso.CLOSED);
  expect(visivel("RECONECTANDO")).toBe(true);
  mudarVisibilidade("visible");
  const nova = await abrirConexao(2);
  receber(nova, retratoJogo());
  expect(visivel("ONLINE")).toBe(true);
});

test("online três vezes com a página visível abre uma conexão só", async () => {
  // M13: só o `useJogo` escuta o `online`; o `useVisibilidade` da tela não reconecta de novo
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  const { ws } = await noJogo();
  act(() => ws.fecharDoServidor(1006));
  act(() => {
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("online"));
  });
  // menos que os 500 ms da espera do `partysocket`: quem abriu foi o `online`
  await act(async () => {
    await new Promise((r) => setTimeout(r, 100));
  });
  expect(WebSocketFalso.instancias).toHaveLength(2);
  // e a tentativa que o `partysocket` tinha agendado não sai depois
  await act(async () => {
    await new Promise((r) => setTimeout(r, 700));
  });
  expect(WebSocketFalso.instancias).toHaveLength(2);
  const nova = WebSocketFalso.ultima();
  act(() => nova.abrir());
  receber(nova, retratoJogo());
  expect(visivel("ONLINE")).toBe(true);
});

class TravaFalsa extends EventTarget {
  release = vi.fn(async () => {});
}

test("CEN-60 · trava de tela ativa escalado e na rodada, solta na sala", async () => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  const travas: TravaFalsa[] = [];
  const pedido = vi.fn(async () => {
    const trava = new TravaFalsa();
    travas.push(trava);
    return trava;
  });
  Object.defineProperty(navigator, "wakeLock", { value: { request: pedido }, configurable: true });
  const assentar = () => act(async () => {});

  const { ws } = await noJogo();
  await assentar();
  expect(pedido).not.toHaveBeenCalled();

  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"] }));
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);

  // escalado e depois na rodada: a mesma trava
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);
  expect(travas[0]?.release).not.toHaveBeenCalled();

  // na rodada mesmo fora da escalação (a mesa tirou a escalação durante a rodada)
  receber(ws, retratoJogo({ escalacao: [], rodada: rodada() }));
  await assentar();
  expect(travas[0]?.release).not.toHaveBeenCalled();

  receber(ws, retratoJogo());
  await assentar();
  expect(travas[0]?.release).toHaveBeenCalledOnce();
});

test("fechamento 4410 com o último retrato escalado solta a trava de tela", async () => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  const travas: TravaFalsa[] = [];
  const pedido = vi.fn(async () => {
    const trava = new TravaFalsa();
    travas.push(trava);
    return trava;
  });
  Object.defineProperty(navigator, "wakeLock", { value: { request: pedido }, configurable: true });
  const assentar = () => act(async () => {});

  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);

  // o jogo foi apagado: o `useJogo` guarda o retrato velho, mas a tela é o formulário (D-64)
  act(() => ws.fecharDoServidor(4410));
  expect(await screen.findByText(ERRO_CODIGO)).toBeDefined();
  await assentar();
  expect(travas[0]?.release).toHaveBeenCalledOnce();
});

test("rodada nova recomeça a rodada no mesmo botão", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  const no = botaoDaRodada();
  relogioFalso();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.getByRole("button", { name: "ESPERA" })).toBe(no);
  ateOVerde();
  apertar(performance.now() + 312);
  expect(screen.getByRole("button", { name: "APERTOU" })).toBe(no);

  receber(
    ws,
    retratoJogo({
      escalacao: ["ana", "pedro"],
      rodada: rodada({
        estado: "fechada",
        respondeu: ["ana"],
        respostas: { ana: { tipo: "tempo", ms: 312 } },
        resultado: { tipo: "vencedor", vencedores: ["ana"], ordem: [], empate: null },
      }),
    }),
  );
  expect(document.querySelector("button.botao-rodada-amarelo")).toBeNull();

  // jogar outra vez: amarelo de novo, sem a vez gasta da anterior
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r2", numero: 2 }) }),
  );
  expect(screen.getByRole("button", { name: "ESPERA" })).toBe(no);
  apertar(performance.now() + 100);
  expect(screen.getByRole("button", { name: "QUEIMOU!" })).toBe(no);

  // a seguinte direto, sem o retrato do fechamento no meio (retratos coalescidos)
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r3", numero: 3 }) }),
  );
  expect(screen.getByRole("button", { name: "ESPERA" })).toBe(no);
  ateOVerde();
  apertar(performance.now() + 250);
  expect(screen.getByRole("button", { name: "APERTOU" })).toBe(no);
  expect(JSON.parse(ws.enviadas.at(-1) ?? "null")).toMatchObject({
    tipo: "responder",
    rodadaId: "r3",
    resposta: { tipo: "tempo", ms: 250 },
  });
});

test("verde re-renderiza só o CardRodada", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  relogioFalso();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  const antes = { ...desenhos };
  expect(antes.barra).toBeGreaterThan(0);
  expect(antes.cardJogo).toBeGreaterThan(0);
  expect(antes.lista).toBeGreaterThan(0);
  ateOVerde();
  expect(screen.getByRole("button", { name: "JÁ!" })).toBeDefined();
  // o motor publica ao card, e só o card desenha de novo
  expect(desenhos.cardRodada).toBeGreaterThan(antes.cardRodada);
  expect({ barra: desenhos.barra, cardJogo: desenhos.cardJogo, lista: desenhos.lista }).toEqual({
    barra: antes.barra,
    cardJogo: antes.cardJogo,
    lista: antes.lista,
  });
});

// ── O painel do avatar (spec R1 §7.4) ──

test("o avatar abre o painel durante a minha rodada", async () => {
  const { ws, usuario } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  const menu = await abrirMenu(usuario);
  // o Som sempre à mão; TROCAR NOME travada com o motivo; SAIR e INSTALAR somem (D-86)
  expect(within(menu).getByRole("button", { name: "DESLIGAR SOM" })).toBeDefined();
  travadaCom(
    within(menu).getByRole("button", { name: "TROCAR NOME E AVATAR" }),
    "Dá para trocar depois da rodada",
  );
  // na minha rodada a main não mostrava o SAIR DO JOGO
  expect(within(menu).queryByRole("button", { name: "SAIR DO JOGO" })).toBeNull();
});

test("assistindo, TROCAR NOME E AVATAR travada (como na main) e SAIR livre", async () => {
  const { ws, usuario } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"] }),
    }),
  );
  const menu = await abrirMenu(usuario);
  travadaCom(
    within(menu).getByRole("button", { name: "TROCAR NOME E AVATAR" }),
    "Dá para trocar depois da rodada",
  );
  expect(
    within(menu).getByRole("button", { name: "SAIR DO JOGO" }).getAttribute("aria-disabled"),
  ).toBeNull();
});

test("o painel não fecha sozinho quando a rodada começa", async () => {
  const { ws, usuario } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  await abrirMenu(usuario);
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.getByRole("dialog")).toBeDefined();
});

test("import do painel que falha duas vezes mostra o aviso com RECARREGAR e a tela do jogo continua", async () => {
  painel.falhas = 2;
  const { usuario } = await noJogo();
  await usuario.click(avatar());
  const recarregar = await screen.findByRole("button", { name: "RECARREGAR" });
  expect(painel.chamadas).toBe(2);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Atualize o app para continuar jogando.", NO_AVISO)).toBeDefined();
  // a tela do jogo segue de pé, e o aviso mora abaixo do card da rodada
  const botao = botaoDaRodada();
  expect(document.contains(botao)).toBe(true);
  expect(depoisDe(botao, recarregar)).toBe(true);
  expect(depoisDe(recarregar, screen.getByRole("list", { name: "JOGADORES" }))).toBe(true);
  expect(screen.getByRole("heading", { name: "Natal 2026" })).toBeDefined();
});

test("import que falha uma vez e passa na segunda abre o painel", async () => {
  painel.falhas = 1;
  const { usuario } = await noJogo();
  await usuario.click(avatar());
  expect(await screen.findByRole("dialog")).toBeDefined();
  expect(painel.chamadas).toBe(2);
  expect(screen.queryByRole("button", { name: "RECARREGAR" })).toBeNull();
});

test("dois toques no avatar com o import em curso abrem um painel só", async () => {
  let soltar = () => {};
  painel.segurar = new Promise<void>((r) => {
    soltar = r;
  });
  const { usuario } = await noJogo();
  await usuario.click(avatar());
  await usuario.click(avatar());
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => soltar());
  expect(await screen.findAllByRole("dialog")).toHaveLength(1);
  // o segundo toque não fechou o que o primeiro abriu
  await act(async () => {});
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

test("o foco devolvido vai ao título do card da rodada, nunca à lista", async () => {
  marcarVersaoNova();
  const { ws } = await noJogo();
  const atualizar = screen.getByRole("button", { name: "ATUALIZAR" });
  act(() => atualizar.focus());
  expect(document.activeElement).toBe(atualizar);
  // a rodada começa sem mim: o aviso some com a tecla focada
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"] }),
    }),
  );
  expect(screen.queryByRole("button", { name: "ATUALIZAR" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "RODADA 1" }));
  expect(document.activeElement?.closest(".jogador-lista")).toBeNull();
});

/** A última mensagem que a página mandou, já lida. */
function ultimaEnviada(ws: WebSocketFalso): unknown {
  const texto = ws.enviadas.at(-1);
  return texto === undefined ? undefined : JSON.parse(texto);
}

/** A tela de trocar nome e avatar. */
const formulario = () => screen.queryByRole("heading", { name: "TROCAR NOME E AVATAR" });

async function abrirTrocar(usuario: ReturnType<typeof userEvent.setup>) {
  const menu = await abrirMenu(usuario);
  await usuario.click(within(menu).getByRole("button", { name: "TROCAR NOME E AVATAR" }));
}

async function pedirNome(usuario: ReturnType<typeof userEvent.setup>, nome: string) {
  await abrirTrocar(usuario);
  const campo = screen.getByRole("textbox", { name: "NOME" });
  await usuario.clear(campo);
  await usuario.type(campo, nome);
  await usuario.click(screen.getByRole("button", { name: "SALVAR" }));
}

test("TROCAR NOME E AVATAR leva à tela de trocar, com o painel fechado e o foco no nome", async () => {
  const { usuario } = await noJogo();
  await abrirTrocar(usuario);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(formulario()).not.toBeNull();
  // é uma página: o card da rodada e a lista saem, a barra fica
  expect(document.querySelector("section.card-rodada")).toBeNull();
  expect(screen.queryByRole("list", { name: "JOGADORES" })).toBeNull();
  const campo = screen.getByRole("textbox", { name: "NOME" });
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(document.activeElement).toBe(campo);
});

test("o retrato com o nome novo volta ao jogo e atualiza o perfil", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  expect(ultimaEnviada(ws)).toEqual({ tipo: "renomear", nome: "Aninha", avatar: ANA.avatar });
  // o retrato antigo de novo (outro motivo): a tela continua
  receber(ws, retratoJogo());
  expect(formulario()).not.toBeNull();
  expect(lerPerfil()).toBeNull();

  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(formulario()).toBeNull();
  expect(lerPerfil()).toEqual({ nome: "Aninha", avatar: ANA.avatar });
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Menu de Aninha" })),
  );
});

test("nome digitado com espaços sobrando fecha quando o retrato traz o normalizado", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Ana  Clara ");
  expect(ultimaEnviada(ws)).toEqual({ tipo: "renomear", nome: "Ana Clara", avatar: ANA.avatar });
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Ana Clara" }, PEDRO, MARIA] }));
  expect(formulario()).toBeNull();
  expect(lerPerfil()).toEqual({ nome: "Ana Clara", avatar: ANA.avatar });
});

test("VOLTAR na tela de trocar volta ao jogo sem mandar nada", async () => {
  const { ws, usuario } = await noJogo();
  await abrirTrocar(usuario);
  const enviadas = ws.enviadas.length;
  await usuario.click(screen.getByRole("button", { name: "VOLTAR" }));
  expect(formulario()).toBeNull();
  expect(document.querySelector("section.card-rodada")).not.toBeNull();
  expect(ws.enviadas).toHaveLength(enviadas);
});

test("TROCAR de novo na tela de trocar só fecha o painel, e o SALVAR continua esperando", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  await abrirTrocar(usuario);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Menu de Ana" })),
  );
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "NOME" }).value).toBe("Aninha");
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(formulario()).toBeNull();
});

test("a rodada toma o lugar da tela de trocar, que não volta depois", async () => {
  const { ws, usuario } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  await abrirTrocar(usuario);
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(formulario()).toBeNull();
  expect(botaoDaRodada()).toBeDefined();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"] }));
  expect(formulario()).toBeNull();
});

test("CEN-16 · SAIR DO JOGO pede confirmação e manda sair", async () => {
  const { ws, usuario } = await noJogo();
  const menu = await abrirMenu(usuario);
  await usuario.click(within(menu).getByRole("button", { name: "SAIR DO JOGO" }));
  const janela = screen.getByRole("alertdialog", { name: "Sair do jogo?" });
  expect(
    within(janela).getByText("Seu nome fica livre e você volta para a tela de entrar"),
  ).toBeDefined();
  await usuario.click(within(janela).getByRole("button", { name: "SAIR" }));
  expect(ultimaEnviada(ws)).toEqual({ tipo: "sair" });
  receber(ws, { tipo: "fora", motivo: "saiu", codigo: CODIGO, nomeJogo: "Natal 2026" });
  expect(await screen.findByRole("heading", { name: `ENTRAR NO JOGO · ${CODIGO}` })).toBeDefined();
});

test("tirado com a janela Sair do jogo? aberta, voltar ao jogo não a reabre", async () => {
  const { ws, usuario } = await noJogo();
  const menu = await abrirMenu(usuario);
  await usuario.click(within(menu).getByRole("button", { name: "SAIR DO JOGO" }));
  expect(screen.getByRole("alertdialog", { name: "Sair do jogo?" })).toBeDefined();
  // a mesa tirou: a tela de entrar no lugar do jogo
  receber(ws, { tipo: "fora", motivo: "removido", codigo: CODIGO, nomeJogo: "Natal 2026" });
  expect(await screen.findByRole("heading", { name: `ENTRAR NO JOGO · ${CODIGO}` })).toBeDefined();
  // pediu de novo e foi aceito na mesma página: nem o painel nem a janela voltam
  receber(ws, retratoJogo());
  await screen.findByRole("button", { name: "Menu de Ana" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("alertdialog", { name: "Sair do jogo?" })).toBeNull();
});

test("CEN-49 · jogar outra vez sai do resultado para a rodada nova", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  relogioFalso();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  ateOVerde();
  apertar(performance.now() + 312);
  receber(
    ws,
    retratoJogo({
      escalacao: ["ana", "pedro"],
      rodada: rodada({
        estado: "fechada",
        respondeu: ["ana", "pedro"],
        respostas: { ana: { tipo: "tempo", ms: 312 } },
        resultado: {
          tipo: "vencedor",
          vencedores: ["ana"],
          ordem: [
            {
              participacaoId: "ana",
              nome: "Ana",
              avatar: ANA.avatar,
              posicao: 1,
              situacao: "tempo",
              ms: 312,
            },
            {
              participacaoId: "pedro",
              nome: "Pedro",
              avatar: PEDRO.avatar,
              posicao: null,
              situacao: "queimou",
              ms: null,
            },
          ],
          empate: null,
        },
      }),
    }),
  );
  // vista em andamento nesta conexão: a revelação com pausa
  expect(screen.getByText("E O VENCEDOR É…")).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(1500);
  });
  // quem ganhou vê só a ordem, sem o "ANA VENCEU!" (N14)
  expect(screen.getByRole("button", { name: "VOCÊ GANHOU!" })).toBeDefined();
  expect(screen.getByRole("list", { name: "ORDEM DE CHEGADA" })).toBeDefined();
  expect(screen.queryByText("ANA VENCEU!")).toBeNull();

  // jogar outra vez: a mesma escalação numa rodada nova
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r2", numero: 2 }) }),
  );
  expect(screen.queryByRole("list", { name: "ORDEM DE CHEGADA" })).toBeNull();
  expect(screen.getByRole("heading", { name: "RODADA 2" })).toBeDefined();
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
});

test("CEN-54 · fim de jogo mostra o placar e VOLTAR AO INÍCIO navega sem mandar mensagem", async () => {
  const { ws, roteador, usuario } = await noJogo();
  receber(ws, {
    tipo: "fim",
    nomeJogo: "Natal 2026",
    placar: [
      { participacaoId: "ana", nome: "Ana", avatar: ANA.avatar, vitorias: 2, melhorMs: 287 },
    ],
    posicoes: [1],
    melhorDaNoite: { participacaoId: "ana", nome: "Ana", avatar: ANA.avatar, ms: 287 },
    eu: "ana",
  });
  expect(await screen.findByText("FIM DE JOGO!")).toBeDefined();
  expect(screen.getByRole("list", { name: "PLACAR" })).toBeDefined();
  // a barra fica, sem o avatar: não há mais participação
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Menu de/ })).toBeNull();
  const enviadas = ws.enviadas.length;
  await usuario.click(screen.getByRole("button", { name: "VOLTAR AO INÍCIO" }));
  await waitFor(() => expect(roteador.state.location.pathname).toBe("/"));
  expect(ws.enviadas.length).toBe(enviadas);
});

const VERSAO_NOVA = "Tem versão nova do Botão da Vez.";

/** O texto impresso do `Aviso` (a região viva repete o mesmo texto um instante depois). */
const NO_AVISO = { selector: ".aviso-texto" } as const;

test("CEN-21 · o escalado não vê o aviso de versão nova na sala", async () => {
  marcarVersaoNova();
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  expect(screen.getByText("VOCÊ FOI ESCALADO!")).toBeDefined();
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  expect(screen.queryByRole("button", { name: "ATUALIZAR" })).toBeNull();
  // nem no resultado, com a escalação mantida para a próxima
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ estado: "fechada" }) }));
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
});

test("quem não está escalado vê o aviso na sala", async () => {
  marcarVersaoNova();
  const { ws } = await noJogo(retratoJogo({ escalacao: ["pedro"] }));
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
  // a rodada começa: some, e nunca na rodada, nem para quem só assiste
  receber(ws, retratoJogo({ escalacao: ["pedro"], rodada: rodada({ escalados: ["pedro"] }) }));
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  // escalado para a próxima: também não
  receber(ws, retratoJogo({ escalacao: ["ana"] }));
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  receber(ws, retratoJogo({ escalacao: [] }));
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
});

test("aviso de versão nova fica abaixo do card da rodada", async () => {
  marcarVersaoNova();
  await noJogo(retratoJogo({ escalacao: ["pedro"] }));
  const aviso = screen.getByText(VERSAO_NOVA, NO_AVISO);
  const card = document.querySelector("section.card-rodada");
  if (card === null) throw new Error("sem card da rodada");
  expect(depoisDe(card, aviso)).toBe(true);
  expect(card.contains(aviso)).toBe(false);
  expect(depoisDe(aviso, screen.getByRole("list", { name: "JOGADORES" }))).toBe(true);
  // e nada entre a barra e o botão
  expect(depoisDe(aviso, botaoDaRodada())).toBe(false);
});

test("o aviso de versão nova aparece no FIM e fora do jogo", async () => {
  marcarVersaoNova();
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana"] }));
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  // fora do jogo (o organizador tirou): a tela de entrar, com o aviso
  receber(ws, { tipo: "fora", motivo: "removido", codigo: CODIGO, nomeJogo: "Natal 2026" });
  expect(await screen.findByText("Você saiu do jogo")).toBeDefined();
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  receber(ws, {
    tipo: "fim",
    nomeJogo: "Natal 2026",
    placar: [],
    posicoes: [],
    melhorDaNoite: null,
    eu: null,
  });
  expect(await screen.findByText("FIM DE JOGO!")).toBeDefined();
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

test("na tela de entrar, o aviso de versão nova fica abaixo de ENTRAR", async () => {
  marcarVersaoNova();
  montar();
  const ws = await abrirConexao();
  receber(ws, ENTRAR);
  const entrar = await screen.findByRole("button", { name: "ENTRAR" });
  const aviso = screen.getByText(VERSAO_NOVA, NO_AVISO);
  expect(depoisDe(entrar, aviso)).toBe(true);
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
});

test("o aviso de versão nova aparece no carregando e no aguardando", async () => {
  marcarVersaoNova();
  montar();
  const ws = await abrirConexao();
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  receber(ws, {
    tipo: "aguardando",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    nome: "Ana",
    avatar: { estilo: "fun-emoji", semente: "Ana" },
  });
  expect(await screen.findByText("Aguardando o organizador aceitar…")).toBeDefined();
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
});

test("INSTALAR O APP mora no painel: na sala sim, escalado não", async () => {
  const { ws, usuario } = await noJogo();
  act(() => {
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn() }));
  });
  const instalar = () => screen.queryByRole("button", { name: "INSTALAR O APP" });
  // fora do painel, nunca
  expect(instalar()).toBeNull();
  await abrirMenu(usuario);
  expect(instalar()).not.toBeNull();
  await usuario.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // escalado: some (D-86)
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"] }));
  await abrirMenu(usuario);
  expect(instalar()).toBeNull();
  await usuario.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  receber(ws, retratoJogo());
  await abrirMenu(usuario);
  expect(instalar()).not.toBeNull();
});

// ── T11 e ATUALIZE O APP (spec E6 §6.5 e §6.6) ──

const SEM_CONEXAO_CELULAR =
  "Confere o Wi-Fi ou os dados do celular. O jogo volta sozinho quando a internet voltar.";

function definirOnLine(valor: boolean) {
  Object.defineProperty(navigator, "onLine", { value: valor, configurable: true });
  act(() => {
    window.dispatchEvent(new Event(valor ? "online" : "offline"));
  });
}

/** O título e o apoio desenhados do `DisplayMensagem` (a região viva repete o mesmo texto). */
function titulosDaMensagem(): string[] {
  return [...document.querySelectorAll(".mensagem-titulo")].map((e) => e.textContent ?? "");
}
function apoiosDaMensagem(): string[] {
  return [...document.querySelectorAll(".mensagem-apoio")].map((e) => e.textContent ?? "");
}

/** O relógio falso desde a montagem: o prazo de 10 s conta dela. Sem `waitFor` daqui em diante. */
function relogioDoPrazo() {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
}

async function andar(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function ateOSocket(n: number): Promise<WebSocketFalso> {
  for (let i = 0; i < 100 && WebSocketFalso.instancias.length < n; i++) await andar(50);
  expect(WebSocketFalso.instancias).toHaveLength(n);
  return WebSocketFalso.ultima();
}

test("T11 no celular offline antes do primeiro retrato", async () => {
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  try {
    montar();
    await waitFor(() => expect(titulosDaMensagem()).toEqual(["SEM CONEXÃO"]));
    expect(apoiosDaMensagem()).toEqual([SEM_CONEXAO_CELULAR]);
    expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
    expect(screen.getByRole("button", { name: "TENTAR AGORA" })).toBeDefined();
    expect(screen.queryByText("Carregando…")).toBeNull();
    // a internet voltou e o primeiro retrato chegou: o jogo assume
    definirOnLine(true);
    const ws = await abrirConexao(WebSocketFalso.instancias.length);
    receber(ws, retratoJogo());
    expect(await screen.findByRole("heading", { name: "Natal 2026" })).toBeDefined();
    expect(titulosDaMensagem()).not.toContain("SEM CONEXÃO");
  } finally {
    Reflect.deleteProperty(navigator, "onLine");
  }
});

test("com retrato a queda continua no jogo, com RECONECTANDO na luz", async () => {
  const { ws } = await noJogo();
  try {
    definirOnLine(false);
    act(() => ws.fecharDoServidor(1006));
    expect(visivel("RECONECTANDO")).toBe(true);
    expect(titulosDaMensagem()).not.toContain("SEM CONEXÃO");
    expect(screen.getByRole("heading", { name: "Natal 2026" })).toBeDefined();
  } finally {
    Reflect.deleteProperty(navigator, "onLine");
  }
});

test("só retratos de tipo desconhecido mostram ATUALIZE O APP e nenhuma T11 aos 10 s", async () => {
  relogioDoPrazo();
  montar();
  const ws = await ateOSocket(1);
  act(() => ws.abrir());
  act(() =>
    ws.receber({
      tipo: "retrato",
      carga: "A",
      versao: 1,
      gravacao: null,
      retrato: { tipo: "sorteio" },
    }),
  );
  await andar();
  expect(titulosDaMensagem()).toEqual(["ATUALIZE O APP"]);
  expect(apoiosDaMensagem()).toEqual(["Atualize o app para continuar jogando."]);
  await andar(10_000);
  expect(titulosDaMensagem()).toEqual(["ATUALIZE O APP"]);
  expect(screen.queryByRole("button", { name: "TENTAR AGORA" })).toBeNull();
  // e a versão nova chegando traz a ATUALIZAR
  act(() => marcarVersaoNova());
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

test("código que não existe continua no formulário depois de 10 s", async () => {
  relogioDoPrazo();
  montar();
  const ws = await ateOSocket(1);
  act(() => ws.abrir());
  act(() => ws.fecharDoServidor(4404));
  await andar();
  expect(screen.getByText(ERRO_CODIGO)).toBeDefined();
  await andar(10_000);
  expect(screen.getByText(ERRO_CODIGO)).toBeDefined();
  expect(titulosDaMensagem()).not.toContain("SEM CONEXÃO");
  expect(screen.queryByRole("button", { name: "TENTAR AGORA" })).toBeNull();
});

test("E4 N1 · SAIR DO JOGO travada sem conexão, com o motivo", async () => {
  const { ws, usuario } = await noJogo();
  const menu = await abrirMenu(usuario);
  const sair = () => within(menu).getByRole("button", { name: "SAIR DO JOGO" });
  expect(sair().getAttribute("aria-disabled")).toBeNull();
  act(() => ws.fecharDoServidor(1006));
  travadaCom(sair(), "Sem conexão com o servidor");
  await usuario.click(sair());
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a janela Sair do jogo fecha quando a conexão cai", async () => {
  const { ws, usuario } = await noJogo();
  const menu = await abrirMenu(usuario);
  await usuario.click(within(menu).getByRole("button", { name: "SAIR DO JOGO" }));
  expect(screen.getByRole("alertdialog", { name: "Sair do jogo?" })).toBeDefined();
  act(() => ws.fecharDoServidor(1006));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("VOLTAR antes do retrato não grava o perfil, e o retrato depois grava o nome novo", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  await usuario.click(screen.getByRole("button", { name: "VOLTAR" }));
  expect(formulario()).toBeNull();
  expect(localStorage.getItem("bdv:perfil")).toBeNull();
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(JSON.parse(localStorage.getItem("bdv:perfil") ?? "null")).toMatchObject({
    nome: "Aninha",
  });
});

test("o retrato do pedido cancelado não fecha o formulário reaberto", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  await usuario.click(screen.getByRole("button", { name: "VOLTAR" }));
  await abrirTrocar(usuario);
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(formulario()).not.toBeNull();
  expect(lerPerfil()).toEqual({ nome: "Aninha", avatar: ANA.avatar });
});
