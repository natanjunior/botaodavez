import {
  type Ator,
  type Comando,
  criarJogo,
  type ItemPlacar,
  type MensagemServidor,
  projetar,
  type Retrato,
  reduzir,
} from "@bdv/domain";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { esquecerMemorias } from "../jogador/memoriaDaPagina.ts";
import { mesaLarga } from "../teste/larguraDaMesa.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import type { ApiJogos } from "./api.ts";
import { type JogoAberto, JogoAbertoProvider, useJogoAberto } from "./jogoAberto.tsx";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { trocarSessaoDaPagina } from "./sessaoDaPagina.ts";
import { TelaMesa } from "./TelaMesa.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const COM: EstadoSessao = { tipo: "com", email: "o@x.com" };
const SESSAO: Sessao = {
  entrar: async () => "ok",
  sair: async () => {},
  jwt: async () => "jwt-1",
  renovar: async () => "jwt-2",
  estado: () => COM,
  assinar: () => () => {},
};

/** Nunca faz `fetch`: a mesa só lê o link do telão (Task 9). */
function apiFalsa(): ApiJogos {
  const nunca = () => new Promise<never>(() => {});
  return {
    listar: vi.fn(nunca),
    criar: vi.fn(nunca),
    apagar: vi.fn(nunca),
    linkTelao: vi.fn(nunca),
    trocarLinkTelao: vi.fn(nunca),
  };
}

/** A da sidebar: a mesma a cada render (uma nova faria a lista reler). */
const API_DA_SIDEBAR = apiFalsa();

function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  const r = projetar(criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }), { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return { ...r, ...parcial };
}

function itemPlacar(
  id: string,
  nome: string,
  vitorias: number,
  melhorMs: number | null,
): ItemPlacar {
  return {
    participacaoId: id,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    vitorias,
    melhorMs,
  };
}

let versao = 0;
function envelope(
  retrato: Retrato = retratoJogo(),
  gravacao: "ok" | "atrasada" | "falhou" | null = "ok",
): MensagemServidor {
  versao += 1;
  return { tipo: "retrato", carga: "A", versao, gravacao, retrato };
}

/** A página do organizador com a mesa dentro, como na rota. */
async function montar() {
  const raiz = createRootRoute({
    component: () => (
      <PaginaOrganizador codigoAtual="K7M4Q" apiJogos={API_DA_SIDEBAR}>
        <TelaMesa
          codigo="K7M4Q"
          sessao={SESSAO}
          api={apiFalsa()}
          urlServidor="http://localhost:8787"
          WebSocket={WebSocketFalso as unknown as typeof WebSocket}
        />
      </PaginaOrganizador>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ["/mesa/K7M4Q"] });
  render(<RouterProvider router={createRouter({ routeTree: raiz, history })} />);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  await waitFor(() => expect(ws.enviadas).toHaveLength(1));
  return { ws, history };
}

function receber(ws: WebSocketFalso, m: MensagemServidor) {
  act(() => ws.receber(m));
}

/** O texto que se lê: sem o desenho dos segmentos, que é `aria-hidden`. */
function legivel(el: Element | undefined): string {
  const copia = el?.cloneNode(true) as Element | undefined;
  for (const escondido of copia?.querySelectorAll("[aria-hidden='true']") ?? []) escondido.remove();
  return copia?.textContent ?? "";
}

const rack = () => document.querySelector(".mesa");
const colunaJogo = () => document.querySelector(".mesa-coluna-jogo");
/** O conteúdo ao lado da sidebar (a sidebar tem o "Carregando…" da lista dela). */
const conteudo = () => document.querySelector('[data-slot="sidebar-inset"]') as HTMLElement;
/** O texto impresso do `Aviso` (a região viva repete o mesmo texto um instante depois). */
const AVISO = { selector: ".aviso-texto" } as const;

beforeEach(() => {
  mesaLarga();
  WebSocketFalso.instancias = [];
  esquecerMemorias();
  versao = 0;
  trocarSessaoDaPagina(SESSAO);
});

afterEach(() => {
  vi.useRealTimers();
  trocarSessaoDaPagina(null);
  vi.restoreAllMocks();
});

test("Carregando… antes do primeiro retrato", async () => {
  await montar();
  expect(within(conteudo()).getByText("Carregando…")).toBeDefined();
  expect(within(conteudo()).getByText("MESA")).toBeDefined();
  expect(rack()).toBeNull();
});

test("jogo apagado e inexistente sem VOLTAR AOS JOGOS", async () => {
  const { ws } = await montar();
  receber(ws, envelope());
  act(() => ws.fecharDoServidor(4410));
  const aviso = (await screen.findByText("Esse jogo foi apagado.", AVISO)).closest(".aviso");
  expect(aviso).not.toBeNull();
  expect(rack()).toBeNull();
  expect(screen.queryByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeNull();
});

test("Não achamos esse jogo. no 4404", async () => {
  const { ws } = await montar();
  act(() => ws.fecharDoServidor(4404));
  expect(await screen.findByText("Não achamos esse jogo.", AVISO)).toBeDefined();
  expect(screen.queryByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeNull();
});

test("O-12 · 4400 mostra Algo deu errado com RECARREGAR", async () => {
  const { ws } = await montar();
  act(() => ws.fecharDoServidor(4400));
  const aviso = (await screen.findByText("Algo deu errado. Recarrega a página.", AVISO)).closest(
    ".aviso",
  );
  expect(within(aviso as HTMLElement).getByRole("button", { name: "RECARREGAR" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "VOLTAR AOS JOGOS" })).toBeNull();
});

test("Reconectando… no topo", async () => {
  const { ws } = await montar();
  receber(ws, envelope());
  expect(screen.queryByText("Reconectando…", AVISO)).toBeNull();
  act(() => ws.fecharDoServidor(1006));
  const aviso = await screen.findByText("Reconectando…", AVISO);
  // no topo da coluna JOGO: a coluna principal (RODADA) não se mexe
  expect(rack()).not.toBeNull();
  expect(aviso.closest(".mesa-coluna-jogo")).toBe(colunaJogo());
});

test("os avisos de gravação e reconectando ficam dentro da coluna JOGO", async () => {
  const { ws } = await montar();
  receber(ws, envelope(retratoJogo(), "atrasada"));
  const gravacao = screen.getByText("O jogo continua, mas a gravação está atrasada.", AVISO);
  expect(gravacao.closest(".mesa-coluna-jogo")).toBe(colunaJogo());
  act(() => ws.fecharDoServidor(1006));
  const reconectando = await screen.findByText("Reconectando…", AVISO);
  expect(reconectando.closest(".mesa-coluna-jogo")).toBe(colunaJogo());
  expect(document.querySelector(".mesa-coluna-principal .aviso")).toBeNull();
});

test("avisos de gravação atrasada e falhou, e somem com ok", async () => {
  const { ws } = await montar();
  const atrasada = "O jogo continua, mas a gravação está atrasada.";
  const falhou =
    "O jogo continua, mas as últimas rodadas podem não ficar gravadas. Avise quem cuida do Botão da Vez.";
  receber(ws, envelope(retratoJogo(), "atrasada"));
  expect(screen.getByText(atrasada, AVISO)).toBeDefined();
  receber(ws, envelope(retratoJogo(), "falhou"));
  expect(screen.queryByText(atrasada, AVISO)).toBeNull();
  expect(screen.getByText(falhou, AVISO)).toBeDefined();
  receber(ws, envelope(retratoJogo(), "ok"));
  expect(screen.queryByText(atrasada, AVISO)).toBeNull();
  expect(screen.queryByText(falhou, AVISO)).toBeNull();
});

test("retrato fim troca o rack pelo FIM DE JOGO", async () => {
  const { ws } = await montar();
  receber(ws, envelope());
  expect(rack()).not.toBeNull();
  receber(
    ws,
    envelope({
      tipo: "fim",
      nomeJogo: "Natal 2026",
      placar: [itemPlacar("ana", "Ana", 1, 287)],
      posicoes: [1],
      melhorDaNoite: {
        participacaoId: "ana",
        nome: "Ana",
        avatar: { estilo: "fun-emoji", semente: "Ana" },
        ms: 287,
      },
      eu: null,
    }),
  );
  expect(screen.getByText("FIM DE JOGO!")).toBeDefined();
  expect(rack()).toBeNull();
});

test("placar com 0 vitórias e o melhor tempo", async () => {
  const { ws } = await montar();
  receber(
    ws,
    envelope(
      retratoJogo({
        placar: [itemPlacar("ana", "Ana", 1, 287), itemPlacar("pedro", "Pedro", 0, null)],
      }),
    ),
  );
  const lateral = document.querySelector(".mesa-coluna-principal") as HTMLElement;
  const linhas = within(
    within(lateral).getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO" }),
  ).getAllByRole("listitem");
  expect(linhas.map(legivel)).toEqual(["1ºAna1 vitória · melhor 0,287", "2ºPedro0 vitórias"]);
});

test("PLACAR da mesa mostra 1º, 1º, 3º", async () => {
  const { ws } = await montar();
  receber(
    ws,
    envelope(
      retratoJogo({
        placar: [
          itemPlacar("ana", "Ana", 2, 300),
          itemPlacar("maria", "Vó Maria", 2, 300),
          itemPlacar("pedro", "Pedro", 1, 250),
        ],
      }),
    ),
  );
  const lateral = document.querySelector(".mesa-coluna-principal") as HTMLElement;
  const linhas = within(
    within(lateral).getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO" }),
  ).getAllByRole("listitem");
  expect(linhas.map(legivel)).toEqual([
    "1ºAna2 vitórias · melhor 0,300",
    "1ºVó Maria2 vitórias · melhor 0,300",
    "3ºPedro1 vitória · melhor 0,250",
  ]);
});

test("placar vazio diz Ninguém entrou ainda", async () => {
  const { ws } = await montar();
  receber(ws, envelope());
  expect(screen.getByText("Ninguém entrou ainda")).toBeDefined();
});

test("o cabeçalho mostra o nome do jogo do retrato", async () => {
  const { ws } = await montar();
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Botão da Vez");
  receber(ws, envelope());
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Natal 2026");
  receber(ws, envelope(retratoJogo({ nomeJogo: "Natal da família" })));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Natal da família");
});

test("a mesa não mostra o aviso com rodada em andamento", async () => {
  marcarVersaoNova();
  const versaoNova = "Tem versão nova do Botão da Vez.";
  const { ws } = await montar();
  receber(ws, envelope());
  const aviso = screen.getByText(versaoNova, AVISO);
  // no topo da coluna JOGO
  expect(aviso.closest(".mesa-coluna-jogo")).toBe(colunaJogo());
  const rodada = {
    id: "r1",
    numero: 1,
    estado: "emAndamento" as const,
    duracaoAmareloMs: 1500,
    escalados: [],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
  };
  receber(ws, envelope(retratoJogo({ rodada })));
  expect(screen.queryByText(versaoNova, AVISO)).toBeNull();
  expect(screen.queryByRole("button", { name: "ATUALIZAR" })).toBeNull();
  receber(ws, envelope(retratoJogo({ rodada: { ...rodada, estado: "fechada" } })));
  expect(screen.getByText(versaoNova, AVISO)).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

// ── T11 da mesa e o N1 da E5 (spec E6 §6.6) ──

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

/** A mesa com a sessão dada, sem `waitFor` (o relógio é falso). */
async function montarComRelogio(sessao: Sessao = SESSAO) {
  const raiz = createRootRoute({
    component: () => (
      <PaginaOrganizador codigoAtual="K7M4Q" apiJogos={API_DA_SIDEBAR}>
        <TelaMesa
          codigo="K7M4Q"
          sessao={sessao}
          api={apiFalsa()}
          urlServidor="http://localhost:8787"
          WebSocket={WebSocketFalso as unknown as typeof WebSocket}
        />
      </PaginaOrganizador>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ["/mesa/K7M4Q"] });
  render(<RouterProvider router={createRouter({ routeTree: raiz, history })} />);
  for (let i = 0; i < 100 && WebSocketFalso.instancias.length === 0; i++) await andar(50);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  return WebSocketFalso.ultima();
}

/** A caixa da T11 (o cabeçalho da página também tem um SAIR). */
const t11 = () => document.querySelector<HTMLElement>(".sem-conexao");

test("N1 · mesa com jwt nulo por rede mostra a T11 aos 10 s com TENTAR AGORA e SAIR", async () => {
  relogioDoPrazo();
  const inicio = Date.now();
  const sair = vi.fn(async () => {});
  const semRede: Sessao = { ...SESSAO, jwt: async () => null, sair };
  trocarSessaoDaPagina(semRede);
  await montarComRelogio(semRede);
  // o socket abre, o `olaDaMesa` rejeita aos 3 s e a conexão tenta de novo, sem nunca um retrato
  while (Date.now() < inicio + 9_900) {
    const ws = WebSocketFalso.ultima();
    if (ws.readyState === WebSocketFalso.CONNECTING) act(() => ws.abrir());
    await andar(100);
  }
  expect(WebSocketFalso.instancias.length).toBeGreaterThan(1);
  expect(t11()).toBeNull();
  expect(within(conteudo()).getByText("Carregando…")).toBeDefined();
  await andar(100);
  const caixa = t11();
  expect(caixa).not.toBeNull();
  const titulo = caixa?.querySelector(".mensagem-titulo")?.textContent;
  expect(titulo).toBe("SEM CONEXÃO");
  expect(caixa?.querySelector(".mensagem-apoio")?.textContent).toBe(
    "Confere a internet deste computador. O jogo volta sozinho quando a internet voltar.",
  );
  expect(within(caixa as HTMLElement).getByRole("button", { name: "TENTAR AGORA" })).toBeDefined();
  const teclaSair = within(caixa as HTMLElement).getByRole("button", { name: "SAIR" });
  act(() => teclaSair.click());
  expect(sair).toHaveBeenCalledTimes(1);
});

test("4401 com renovação e retrato logo depois não mostra a T11", async () => {
  relogioDoPrazo();
  const renovar = vi.fn(async () => "jwt-2");
  const sessao: Sessao = { ...SESSAO, renovar };
  trocarSessaoDaPagina(sessao);
  const ws = await montarComRelogio(sessao);
  act(() => ws.abrir());
  await andar();
  act(() => ws.fecharDoServidor(4401));
  expect(renovar).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 100 && WebSocketFalso.instancias.length < 2; i++) await andar(100);
  const nova = WebSocketFalso.ultima();
  act(() => nova.abrir());
  await andar();
  expect(t11()).toBeNull();
  act(() => nova.receber(envelope()));
  await andar(12_000);
  expect(t11()).toBeNull();
  expect(rack()).not.toBeNull();
});

test("jogo apagado continua no aviso depois de 10 s", async () => {
  relogioDoPrazo();
  const ws = await montarComRelogio();
  act(() => ws.abrir());
  await andar();
  act(() => ws.fecharDoServidor(4410));
  await andar(10_000);
  expect(screen.getByText("Esse jogo foi apagado.", AVISO)).toBeDefined();
  expect(t11()).toBeNull();
  expect(screen.queryByRole("button", { name: "TENTAR AGORA" })).toBeNull();
});

const AVATAR = { estilo: "fun-emoji", semente: "s" } as const;
const PEDIDO_ANA = { participacaoId: "p-ana", nome: "Ana", avatar: AVATAR };
const emJogo = (participacaoId: string, nome: string) => ({
  participacaoId,
  nome,
  avatar: AVATAR,
  presenca: "online" as const,
  vistoPorUltimo: null,
});
const comJogo = (parcial: Partial<RetratoJogo>) => envelope(retratoJogo(parcial));
const botao = (nome: string) => screen.getByRole("button", { name: nome });

test("E5 T10 · depois de ACEITAR o foco vai à linha nova em JOGADORES", async () => {
  const { ws } = await montar();
  const BIA = emJogo("p-bia", "Bia");
  receber(ws, comJogo({ pedidos: [PEDIDO_ANA], jogadores: [BIA] }));
  botao("ACEITAR Ana").focus();
  act(() => botao("ACEITAR Ana").click());
  // o pedido já saiu e a linha ainda não chegou: o foco espera
  receber(ws, comJogo({ jogadores: [BIA] }));
  receber(ws, comJogo({ jogadores: [BIA, emJogo("p-ana", "Ana")] }));
  expect(document.activeElement).toBe(botao("ESCALAR Ana"));
  // só uma vez: os retratos seguintes não puxam o foco de volta
  botao("ESCALAR Bia").focus();
  receber(ws, comJogo({ jogadores: [BIA, emJogo("p-ana", "Ana")] }));
  expect(document.activeElement).toBe(botao("ESCALAR Bia"));
});

test("o foco não é puxado se a pessoa já foi para outra tecla depois do ACEITAR", async () => {
  const { ws } = await montar();
  const BIA = emJogo("p-bia", "Bia");
  receber(ws, comJogo({ pedidos: [PEDIDO_ANA], jogadores: [BIA] }));
  botao("ACEITAR Ana").focus();
  act(() => botao("ACEITAR Ana").click());
  botao("ESCALAR Bia").focus();
  receber(ws, comJogo({ jogadores: [BIA, emJogo("p-ana", "Ana")] }));
  expect(document.activeElement).toBe(botao("ESCALAR Bia"));
});

/** Ana e Pedro jogaram a r1 e Ana venceu: o retrato da mesa com o resultado na tela. */
function retratoComResultado(): RetratoJogo {
  const org = { tipo: "organizador" } as const;
  let estado = criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" });
  const fazer = (ator: Ator, comando: Comando, agora = 1000) => {
    const saida = reduzir(estado, ator, comando, agora);
    if (!saida.ok) throw new Error(JSON.stringify(saida.recusa));
    estado = saida.estado;
  };
  for (const [id, nome] of [
    ["ana", "Ana"],
    ["pedro", "Pedro"],
  ] as const) {
    fazer(
      { tipo: "sistema" },
      {
        tipo: "pedirEntrada",
        participacaoId: id,
        identidade: `id-${id}`,
        nome,
        avatar: { estilo: "fun-emoji", semente: nome },
        organizador: false,
      },
    );
    fazer(org, { tipo: "aceitar", participacaoId: id });
  }
  fazer(org, { tipo: "escalar", participacaoIds: ["ana", "pedro"] });
  fazer(org, { tipo: "jogar", rodadaId: "r1", sorteio: 0.45 });
  const tempo = (ms: number) => ({ tipo: "tempo", ms }) as const;
  fazer(
    { tipo: "jogador", participacaoId: "ana" },
    { tipo: "responder", rodadaId: "r1", resposta: tempo(287) },
    9000,
  );
  fazer(
    { tipo: "jogador", participacaoId: "pedro" },
    { tipo: "responder", rodadaId: "r1", resposta: tempo(400) },
    9000,
  );
  const r = projetar(estado, { tipo: "organizador" });
  if (r.tipo !== "jogo" || r.rodada?.estado !== "fechada") throw new Error("sem resultado");
  return r;
}

test("N10 · TROCAR JOGADORES não manda escalar, tira o resultado da tela e foca o título de JOGADORES sem rolar", async () => {
  const { ws } = await montar();
  receber(ws, envelope(retratoComResultado()));
  const trocar = screen.getByRole("button", { name: "TROCAR JOGADORES" });
  expect(screen.getByRole("button", { name: "JOGAR OUTRA VEZ" })).toBeDefined();
  const enviadasAntes = ws.enviadas.length;
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  act(() => trocar.click());
  // nenhum comando: a escalação continua a mesma
  expect(ws.enviadas.slice(enviadasAntes)).toEqual([]);
  // o resultado sai no mesmo render: a RODADA volta ao JOGAR
  expect(screen.queryByRole("button", { name: "JOGAR OUTRA VEZ" })).toBeNull();
  expect(screen.getByRole("button", { name: "JOGAR" })).toBeDefined();
  const titulo = document.getElementById("mesa-titulo-jogadores");
  expect(document.activeElement).toBe(titulo);
  expect(foco).toHaveBeenCalledWith(expect.objectContaining({ preventScroll: true }));
  foco.mockRestore();
});

const lido: (JogoAberto | null)[] = [];
function Le() {
  lido.push(useJogoAberto());
  return null;
}

test("a TelaMesa anuncia o jogo aberto", async () => {
  lido.length = 0;
  const raiz = createRootRoute({
    component: () => (
      <JogoAbertoProvider>
        <Le />
        <TelaMesa
          codigo="K7M4Q"
          sessao={SESSAO}
          api={apiFalsa()}
          urlServidor="http://localhost:8787"
          WebSocket={WebSocketFalso as unknown as typeof WebSocket}
        />
      </JogoAbertoProvider>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ["/mesa/K7M4Q"] });
  render(<RouterProvider router={createRouter({ routeTree: raiz, history })} />);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  receber(ws, envelope());
  expect(lido.at(-1)).toEqual({ codigo: "K7M4Q", nome: "Natal 2026", encerrado: false });
});
