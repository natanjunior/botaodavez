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

/** Conta os desenhos do cabeçalho e da lista: o verde não pode passar por eles. */
const desenhos = vi.hoisted(() => ({ cabecalho: 0, lista: 0 }));

vi.mock("./CabecalhoJogo.tsx", async (original) => {
  const real = await original<typeof import("./CabecalhoJogo.tsx")>();
  return {
    ...real,
    CabecalhoJogo(p: Parameters<typeof real.CabecalhoJogo>[0]) {
      desenhos.cabecalho += 1;
      return <real.CabecalhoJogo {...p} />;
    },
  };
});

vi.mock("./ListaJogadores.tsx", async (original) => {
  const real = await original<typeof import("./ListaJogadores.tsx")>();
  return {
    ...real,
    ListaJogadores(p: Parameters<typeof real.ListaJogadores>[0]) {
      desenhos.lista += 1;
      return <real.ListaJogadores {...p} />;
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

/** Um `pointerdown` no botão da rodada, com o carimbo `instante`. */
function apertar(instante: number) {
  const botao = document.querySelector<HTMLButtonElement>("button.botao-rodada");
  if (botao === null) throw new Error("sem botão da rodada");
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

beforeEach(() => {
  localStorage.clear();
  esquecerMemorias();
  WebSocketFalso.instancias = [];
  desenhos.cabecalho = 0;
  desenhos.lista = 0;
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

test("retrato entrar mostra a tela de entrar com o nome do jogo", async () => {
  montar();
  const ws = await abrirConexao();
  receber(ws, ENTRAR);
  expect(await screen.findByRole("heading", { name: "Natal 2026" })).toBeDefined();
  expect(screen.getByRole("heading", { name: "ENTRAR NO JOGO" })).toBeDefined();
  expect(screen.getByRole("textbox", { name: "NOME" })).toBeDefined();
});

test("CEN-06 · aguardando mostra o aviso com meu nome", async () => {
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

test("minha luz ONLINE com a conexão aberta; OFFLINE e Reconectando… quando cai", async () => {
  const { ws } = await noJogo();
  expect(visivel("ONLINE")).toBe(true);
  expect(visivel("OFFLINE")).toBe(false);
  expect(screen.queryByText("Reconectando…")).toBeNull();
  act(() => ws.fecharDoServidor(1006));
  expect(visivel("OFFLINE")).toBe(true);
  expect(visivel("ONLINE")).toBe(false);
  expect(screen.getByText("Reconectando…")).toBeDefined();
});

test("o cabeçalho mostra meu nome e o mudo guarda a escolha", async () => {
  const { usuario } = await noJogo();
  const banner = screen.getByRole("region", { name: "Natal 2026" });
  expect(within(banner).getByText("Ana")).toBeDefined();
  expect(within(banner).getByText(CODIGO)).toBeDefined();
  expect(visivel("SOM LIGADO")).toBe(true);
  await usuario.click(screen.getByRole("button", { name: "DESLIGAR SOM" }));
  expect(visivel("SOM DESLIGADO")).toBe(true);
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

test("CEN-17 · espectador vê os escalados e a lista de rivais", async () => {
  const { ws } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"] }),
    }),
  );
  expect(screen.getByText("Pedro × Vó Maria")).toBeDefined();
  expect(document.querySelector("button.botao-rodada")).toBeNull();
  const rivais = screen.getByRole("list", { name: "RIVAIS" });
  expect(
    within(rivais)
      .getAllByRole("listitem")
      .map((l) => l.textContent),
  ).toEqual(["PedroAguardando", "Vó MariaAguardando"]);
  expect(screen.queryByRole("list", { name: "JOGADORES" })).toBeNull();
});

test("CEN-30 · rivais com Já apertou e Aguardando, compactos acima de 4", async () => {
  const { ws } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["ana", "pedro", "maria"],
      rodada: rodada({ escalados: ["ana", "pedro", "maria"], respondeu: ["pedro"] }),
    }),
  );
  const rivais = screen.getByRole("list", { name: "RIVAIS" });
  const linhas = within(rivais).getAllByRole("listitem");
  expect(linhas.map((l) => l.textContent)).toEqual([
    "AnaAguardando",
    "PedroJá apertou",
    "Vó MariaAguardando",
  ]);
  expect(linhas[0]?.className).toContain("lista-destaque");
  // nenhum tempo dos outros durante a rodada (D-26)
  expect(rivais.textContent).not.toMatch(/\d,\d{3}/);

  const cinco = [ANA, PEDRO, MARIA, jogador("zeca", "Zeca"), jogador("rosa", "Tia Rosa")];
  const ids = cinco.map((j) => j.participacaoId);
  receber(
    ws,
    retratoJogo({
      jogadores: cinco,
      escalacao: ids,
      rodada: rodada({ escalados: ids, respondeu: ["pedro"] }),
    }),
  );
  const compacta = screen.getByRole("list", { name: "RIVAIS" });
  expect(compacta.className).toContain("lista-compacta");
  expect(within(compacta).getByText("Pedro, Já apertou")).toBeDefined();
});

test("ocultar suspende e mostrar retoma a conexão", async () => {
  const { ws } = await noJogo();
  mudarVisibilidade("hidden");
  expect(ws.readyState).toBe(WebSocketFalso.CLOSED);
  expect(visivel("OFFLINE")).toBe(true);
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

test("rodada nova remonta o módulo da rodada", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  relogioFalso();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  ateOVerde();
  apertar(performance.now() + 312);
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,312" })).toBeDefined();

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

  // jogar outra vez: amarelo de novo, sem o tempo nem a vez gasta da anterior
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r2", numero: 2 }) }),
  );
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  expect(screen.getByRole("img", { name: "MEU TEMPO: vazio" })).toBeDefined();
  apertar(performance.now() + 100);
  expect(screen.getByRole("button", { name: "QUEIMOU!" })).toBeDefined();

  // a seguinte direto, sem o retrato do fechamento no meio (retratos coalescidos)
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r3", numero: 3 }) }),
  );
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  ateOVerde();
  apertar(performance.now() + 250);
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,250" })).toBeDefined();
});

test("verde re-renderiza só o ModuloRodada", async () => {
  const { ws } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  relogioFalso();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  const antes = { ...desenhos };
  expect(antes.cabecalho).toBeGreaterThan(0);
  expect(antes.lista).toBeGreaterThan(0);
  ateOVerde();
  expect(screen.getByRole("button", { name: "JÁ!" })).toBeDefined();
  expect(desenhos).toEqual(antes);
});

/** A última mensagem que a página mandou, já lida. */
function ultimaEnviada(ws: WebSocketFalso): unknown {
  const texto = ws.enviadas.at(-1);
  return texto === undefined ? undefined : JSON.parse(texto);
}

const blocoTrocar = () => screen.queryByRole("heading", { name: "TROCAR NOME" });

async function pedirNome(usuario: ReturnType<typeof userEvent.setup>, nome: string) {
  await usuario.click(screen.getByRole("button", { name: "TROCAR NOME" }));
  const campo = screen.getByRole("textbox", { name: "NOME" });
  await usuario.clear(campo);
  await usuario.type(campo, nome);
  await usuario.click(screen.getByRole("button", { name: "SALVAR" }));
}

test("o retrato com o nome novo fecha o bloco e atualiza o perfil", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  expect(ultimaEnviada(ws)).toEqual({ tipo: "renomear", nome: "Aninha", avatar: ANA.avatar });
  // o retrato antigo de novo (outro motivo): o bloco continua aberto
  receber(ws, retratoJogo());
  expect(blocoTrocar()).not.toBeNull();
  expect(lerPerfil()).toBeNull();

  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(blocoTrocar()).toBeNull();
  expect(screen.getByRole("heading", { name: "SALA" })).toBeDefined();
  expect(lerPerfil()).toEqual({ nome: "Aninha", avatar: ANA.avatar });
  // o foco volta para a tecla que abriu o bloco
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "TROCAR NOME" }));
});

test("nome digitado com espaços sobrando fecha quando o retrato traz o normalizado", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Ana  Clara ");
  expect(ultimaEnviada(ws)).toEqual({ tipo: "renomear", nome: "Ana Clara", avatar: ANA.avatar });
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Ana Clara" }, PEDRO, MARIA] }));
  expect(blocoTrocar()).toBeNull();
  expect(lerPerfil()).toEqual({ nome: "Ana Clara", avatar: ANA.avatar });
});

test("CANCELAR volta ao módulo de antes", async () => {
  const { ws, usuario } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  expect(screen.getByRole("heading", { name: "PRÓXIMA RODADA" })).toBeDefined();
  await usuario.click(screen.getByRole("button", { name: "TROCAR NOME" }));
  expect(blocoTrocar()).not.toBeNull();
  expect(screen.queryByRole("heading", { name: "PRÓXIMA RODADA" })).toBeNull();
  const enviadas = ws.enviadas.length;
  await usuario.click(screen.getByRole("button", { name: "CANCELAR" }));
  expect(blocoTrocar()).toBeNull();
  expect(screen.getByRole("heading", { name: "PRÓXIMA RODADA" })).toBeDefined();
  expect(ws.enviadas).toHaveLength(enviadas);
});

test("TROCAR NOME travado na rodada com o motivo", async () => {
  const { ws, usuario } = await noJogo();
  receber(
    ws,
    retratoJogo({
      escalacao: ["pedro", "maria"],
      rodada: rodada({ escalados: ["pedro", "maria"] }),
    }),
  );
  const tecla = screen.getByRole("button", { name: "TROCAR NOME" });
  expect(tecla.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Dá para trocar depois desta rodada")).toBeDefined();
  await usuario.click(tecla);
  expect(blocoTrocar()).toBeNull();

  // na minha rodada, as teclas de baixo nem aparecem (spec §6.3: "fora da rodada")
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(screen.queryByRole("button", { name: "TROCAR NOME" })).toBeNull();
  expect(screen.queryByRole("button", { name: "SAIR DO JOGO" })).toBeNull();
});

test("rodada que começa com o bloco aberto e eu escalado fecha o bloco", async () => {
  const { ws, usuario } = await noJogo(retratoJogo({ escalacao: ["ana", "pedro"] }));
  await usuario.click(screen.getByRole("button", { name: "TROCAR NOME" }));
  expect(blocoTrocar()).not.toBeNull();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(blocoTrocar()).toBeNull();
  expect(screen.getByRole("heading", { name: "RODADA 1" })).toBeDefined();
  // a rodada parou: o bloco não volta por cima da parada
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ estado: "parada" }) }));
  expect(screen.getByText("RODADA PARADA")).toBeDefined();
  expect(blocoTrocar()).toBeNull();
});

test("CEN-16 · SAIR DO JOGO pede confirmação e manda sair", async () => {
  const { ws, usuario } = await noJogo();
  await usuario.click(screen.getByRole("button", { name: "SAIR DO JOGO" }));
  const janela = screen.getByRole("alertdialog", { name: "Sair do jogo?" });
  expect(
    within(janela).getByText("Seu nome fica livre e você volta para a tela de entrar"),
  ).toBeDefined();
  await usuario.click(within(janela).getByRole("button", { name: "SAIR" }));
  expect(ultimaEnviada(ws)).toEqual({ tipo: "sair" });
  receber(ws, { tipo: "fora", motivo: "saiu", codigo: CODIGO, nomeJogo: "Natal 2026" });
  expect(await screen.findByRole("heading", { name: "ENTRAR NO JOGO" })).toBeDefined();
});

test("tirado com a janela Sair do jogo? aberta, voltar ao jogo não a reabre", async () => {
  const { ws, usuario } = await noJogo();
  await usuario.click(screen.getByRole("button", { name: "SAIR DO JOGO" }));
  expect(screen.getByRole("alertdialog", { name: "Sair do jogo?" })).toBeDefined();
  // a mesa tirou: a tela de entrar no lugar do jogo
  receber(ws, { tipo: "fora", motivo: "removido", codigo: CODIGO, nomeJogo: "Natal 2026" });
  expect(await screen.findByRole("heading", { name: "ENTRAR NO JOGO" })).toBeDefined();
  // pediu de novo e foi aceito na mesma página
  receber(ws, retratoJogo());
  await screen.findByRole("button", { name: "SAIR DO JOGO" });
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
  expect(screen.getByText("ANA VENCEU!")).toBeDefined();
  expect(screen.getByRole("button", { name: "VOCÊ GANHOU!" })).toBeDefined();

  // jogar outra vez: a mesma escalação numa rodada nova
  receber(
    ws,
    retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada({ id: "r2", numero: 2 }) }),
  );
  expect(screen.queryByText("ANA VENCEU!")).toBeNull();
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

test("a sala mostra INSTALAR O APP e o escalado não", async () => {
  const { ws } = await noJogo();
  act(() => {
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn() }));
  });
  const instalar = () => screen.queryByRole("button", { name: "INSTALAR O APP" });
  expect(instalar()).not.toBeNull();
  // escalado, na rodada e assistindo: nunca
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"] }));
  expect(instalar()).toBeNull();
  receber(ws, retratoJogo({ escalacao: ["ana", "pedro"], rodada: rodada() }));
  expect(instalar()).toBeNull();
  receber(ws, retratoJogo({ rodada: rodada({ id: "r2", escalados: ["pedro", "maria"] }) }));
  expect(instalar()).toBeNull();
  receber(ws, retratoJogo());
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

test("com retrato a queda continua Reconectando…", async () => {
  const { ws } = await noJogo();
  try {
    definirOnLine(false);
    act(() => ws.fecharDoServidor(1006));
    expect(screen.getByText("Reconectando…")).toBeDefined();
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
  const sair = () => screen.getByRole("button", { name: "SAIR DO JOGO" });
  expect(sair().getAttribute("aria-disabled")).toBeNull();
  act(() => ws.fecharDoServidor(1006));
  expect(sair().getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Sem conexão com o servidor")).toBeDefined();
  await usuario.click(sair());
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a janela Sair do jogo fecha quando a conexão cai", async () => {
  const { ws, usuario } = await noJogo();
  await usuario.click(screen.getByRole("button", { name: "SAIR DO JOGO" }));
  expect(screen.getByRole("alertdialog", { name: "Sair do jogo?" })).toBeDefined();
  act(() => ws.fecharDoServidor(1006));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("CANCELAR antes do retrato não grava o perfil, e o retrato depois grava o nome novo", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  await usuario.click(screen.getByRole("button", { name: "CANCELAR" }));
  expect(blocoTrocar()).toBeNull();
  expect(localStorage.getItem("bdv:perfil")).toBeNull();
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(JSON.parse(localStorage.getItem("bdv:perfil") ?? "null")).toMatchObject({
    nome: "Aninha",
  });
});

test("o retrato do pedido cancelado não fecha o bloco reaberto", async () => {
  const { ws, usuario } = await noJogo();
  await pedirNome(usuario, "Aninha");
  await usuario.click(screen.getByRole("button", { name: "CANCELAR" }));
  await usuario.click(screen.getByRole("button", { name: "TROCAR NOME" }));
  receber(ws, retratoJogo({ jogadores: [{ ...ANA, nome: "Aninha" }, PEDRO, MARIA] }));
  expect(blocoTrocar()).not.toBeNull();
  expect(lerPerfil()).toEqual({ nome: "Aninha", avatar: ANA.avatar });
});
