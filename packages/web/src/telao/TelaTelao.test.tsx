import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  FECHAMENTO,
  projetar,
  type Resposta,
  reduzir,
} from "@bdv/domain";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sonda } from "../aparelho/sonda.ts";
import { type Som, type Tocador, trocarTocadorDaPagina } from "../aparelho/sons.ts";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { esquecerMemorias } from "../jogador/memoriaDaPagina.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { enderecoVisivel } from "./endereco.ts";
import { TelaTelao } from "./TelaTelao.tsx";

const CODIGO = "K7M4Q";
const SEGREDO = "abcdefghijklmnopqrstuv"; // 22 caracteres base64url
const LINK_INVALIDO = "Esse link de telão não vale mais. Peça o link novo na mesa.";
const PAUSA_MS = 1500;
const NOITE = new Date(2026, 11, 24, 22, 0).getTime();

const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const quem = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const t = (ms: number): Resposta => ({ tipo: "tempo", ms });
const Q: Resposta = { tipo: "queimou" };

/** O tocador falso: registra o que tocou; `liberar()` libera e avisa quem assina. */
let sons: Som[];
let liberado: boolean;
let gestoLibera: boolean;
let ouvintes: Set<() => void>;
const tocadorFalso: Tocador = {
  tocar: (som) => void sons.push(som),
  // o gesto global (pointerdown, antes do click) libera o áudio, como no navegador
  desbloquear() {
    if (!gestoLibera || liberado) return;
    liberado = true;
    for (const o of ouvintes) o();
  },
  retomar() {},
  liberado: () => liberado,
  async liberar() {
    liberado = true;
    for (const o of ouvintes) o();
    return true;
  },
  assinar(o) {
    ouvintes.add(o);
    return () => {
      ouvintes.delete(o);
    };
  },
};

let sonda: Sonda;
let estado: EstadoJogo;
let ws: WebSocketFalso | null;
let versao: number;

/** O telão recebe o retrato do estado atual pela conexão aberta. */
function enviar() {
  const atual = ws;
  if (atual === null) return;
  versao += 1;
  const retrato = projetar(estado, { tipo: "telao" });
  act(() => atual.receber({ tipo: "retrato", carga: "A", versao, gravacao: null, retrato }));
}

function fazer(ator: Ator, comando: Comando, olhando = true): void {
  const saida = reduzir(estado, ator, comando, NOITE);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  estado = saida.estado;
  if (olhando) enviar();
}

/** Jogo "Natal 2026" com essas pessoas ativas e online; o telão ainda não abriu. */
function jogoCom(ids: string[]): void {
  estado = criarJogo({ codigo: CODIGO, nome: "Natal 2026" });
  for (const id of ids) {
    const nome = id.charAt(0).toUpperCase() + id.slice(1);
    fazer(
      SISTEMA,
      {
        tipo: "pedirEntrada",
        participacaoId: id,
        identidade: `id-${id}`,
        nome,
        avatar: { estilo: "fun-emoji", semente: nome },
        organizador: false,
      },
      false,
    );
    fazer(ORG, { tipo: "aceitar", participacaoId: id }, false);
  }
}

const escalar = (ids: string[], olhando = true) =>
  fazer(ORG, { tipo: "escalar", participacaoIds: ids }, olhando);
const jogar = (rodadaId: string, olhando = true) =>
  fazer(ORG, { tipo: "jogar", rodadaId, sorteio: 0.45 }, olhando);
const responder = (id: string, rodadaId: string, resposta: Resposta, olhando = true) =>
  fazer(quem(id), { tipo: "responder", rodadaId, resposta }, olhando);

function disputar(rodadaId: string, respostas: Record<string, Resposta>, olhando = true): void {
  escalar(Object.keys(respostas), olhando);
  jogar(rodadaId, olhando);
  for (const [id, resposta] of Object.entries(respostas))
    responder(id, rodadaId, resposta, olhando);
}

function montar(segredo: string | null = SEGREDO) {
  render(
    <TelaTelao
      codigo={CODIGO}
      segredo={segredo}
      WebSocket={WebSocketFalso as unknown as typeof WebSocket}
      urlServidor="http://localhost:8787"
    />,
  );
  return userEvent.setup({ advanceTimers: avancarSeFalso });
}

function avancarSeFalso(ms: number) {
  if (vi.isFakeTimers()) vi.advanceTimersByTime(ms);
}

/** Monta, abre a conexão e entrega o primeiro retrato (o estado de agora). */
async function abrirTelao(segredo: string = SEGREDO) {
  const usuario = montar(segredo);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const atual = WebSocketFalso.ultima();
  act(() => atual.abrir());
  await waitFor(() => expect(atual.enviadas.length).toBeGreaterThan(0));
  ws = atual;
  enviar();
  await screen.findByRole("heading", { level: 1, name: "Natal 2026" });
  return usuario;
}

/** Daqui em diante, o relógio da pausa é falso. */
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

function passar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** O título grande do momento (o `DisplayMensagem` desenha e anuncia: aqui só o desenho). */
function titulos(): string[] {
  return [...document.querySelectorAll(".mensagem-titulo")].map((e) => e.textContent ?? "");
}
function apoios(): string[] {
  return [...document.querySelectorAll(".mensagem-apoio")].map((e) => e.textContent ?? "");
}

function lista(rotulo: string): HTMLElement {
  return screen.getByRole("list", { name: rotulo });
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  localStorage.clear();
  esquecerMemorias();
  WebSocketFalso.instancias = [];
  ws = null;
  versao = 0;
  sons = [];
  liberado = false;
  gestoLibera = false;
  ouvintes = new Set();
  trocarTocadorDaPagina(tocadorFalso);
  sonda = { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
  window.__bdvSonda = sonda;
  // o jsdom não desenha em canvas (o confete)
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  trocarTocadorDaPagina(null);
  esquecerMemorias();
  Reflect.deleteProperty(window, "__bdvSonda");
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(navigator, "wakeLock");
});

test("sem segredo ou com #abc mostra o link inválido sem abrir o socket", async () => {
  const { unmount } = render(<TelaTelao codigo={CODIGO} segredo={null} />);
  expect(screen.getByText(LINK_INVALIDO)).toBeDefined();
  unmount();
  render(
    <TelaTelao
      codigo={CODIGO}
      segredo="abc"
      WebSocket={WebSocketFalso as unknown as typeof WebSocket}
    />,
  );
  expect(screen.getByText(LINK_INVALIDO)).toBeDefined();
  await act(async () => {});
  expect(WebSocketFalso.instancias).toHaveLength(0);
  // nada clicável, nem o som
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});

test("manda o ola do telão com o segredo", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  const ola = JSON.parse(WebSocketFalso.ultima().enviadas[0] ?? "{}");
  expect(ola).toEqual({ tipo: "ola", papel: "telao", segredo: SEGREDO });
  expect(WebSocketFalso.ultima().url).toContain(`/ws/${CODIGO}`);
});

test("4404 e 4410 mostram o link inválido", async () => {
  for (const codigo of [FECHAMENTO.naoExiste, FECHAMENTO.apagado]) {
    WebSocketFalso.instancias = [];
    esquecerMemorias();
    jogoCom(["ana", "pedro"]);
    await abrirTelao();
    act(() => WebSocketFalso.ultima().fecharDoServidor(codigo));
    expect(await screen.findByText(LINK_INVALIDO)).toBeDefined();
    expect(screen.queryByRole("heading", { level: 1, name: "Natal 2026" })).toBeNull();
    document.body.innerHTML = "";
  }
});

test("tela 4400 igual à da main: o link inválido, sem RECARREGAR", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  act(() => WebSocketFalso.ultima().fecharDoServidor(FECHAMENTO.semOla));
  expect(await screen.findByText(LINK_INVALIDO)).toBeDefined();
  expect(screen.queryByRole("button", { name: "RECARREGAR" })).toBeNull();
});

test("depois do link inválido, o link novo na mesma aba reabre a conexão com o segredo novo", async () => {
  jogoCom(["ana", "pedro"]);
  const props = {
    codigo: CODIGO,
    WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    urlServidor: "http://localhost:8787",
  };
  const { rerender } = render(<TelaTelao {...props} segredo={SEGREDO} />);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const antiga = WebSocketFalso.ultima();
  act(() => antiga.abrir());
  await waitFor(() => expect(antiga.enviadas.length).toBeGreaterThan(0));
  act(() => antiga.fecharDoServidor(FECHAMENTO.naoExiste));
  expect(await screen.findByText(LINK_INVALIDO)).toBeDefined();

  const SEGREDO_NOVO = "zyxwvutsrqponmlkjihgfe";
  rerender(<TelaTelao {...props} segredo={SEGREDO_NOVO} />);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(2));
  const nova = WebSocketFalso.ultima();
  act(() => nova.abrir());
  await waitFor(() => expect(nova.enviadas.length).toBeGreaterThan(0));
  expect(JSON.parse(nova.enviadas[0] ?? "{}")).toEqual({
    tipo: "ola",
    papel: "telao",
    segredo: SEGREDO_NOVO,
  });
  ws = nova;
  enviar();
  expect(await screen.findByRole("heading", { level: 1, name: "Natal 2026" })).toBeDefined();
  expect(screen.queryByText(LINK_INVALIDO)).toBeNull();
});

test("o segredo não aparece no DOM", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  expect(document.body.innerHTML).not.toContain(SEGREDO);
  disputar("r1", { ana: t(312), pedro: t(400) });
  expect(document.body.innerHTML).not.toContain(SEGREDO);
});

test("CEN-51 · parado com QR, código, jogadores e o último vencedor", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  disputar("r1", { ana: t(312), pedro: Q });
  fazer(quem("pedro"), { tipo: "desconectou" });
  // a escalação mudou depois do resultado: o telão volta ao parado
  escalar(["ana"]);
  const endereco = enderecoVisivel(`${window.location.origin}/${CODIGO}`);
  expect(endereco).not.toContain("http");
  expect(screen.getByText(`Entre em ${endereco}`)).toBeDefined();
  expect(screen.getByRole("img", { name: `QR code para entrar em ${endereco}` })).toBeDefined();
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  const jogadores = lista("JOGADORES");
  expect(jogadores.textContent).toContain("Ana");
  expect(jogadores.textContent).toContain("Online");
  expect(jogadores.textContent).toContain("Pedro");
  expect(jogadores.textContent).toContain("Offline");
  const ultimo = lista("ÚLTIMO VENCEDOR");
  expect(ultimo.textContent).toContain("Ana");
  expect(ultimo.querySelector(".lista-valor")).not.toBeNull();
  // o telão parado não tem tecla além do som
  expect(screen.getAllByRole("button")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "LIGAR SOM" })).toBeDefined();
});

test("parado com mais de 12 jogadores vai para 2 colunas, com os nomes na tela", async () => {
  const ids = Array.from({ length: 13 }, (_, i) => `j${String(i).padStart(2, "0")}`);
  jogoCom(ids);
  await abrirTelao();
  const jogadores = lista("JOGADORES");
  expect(jogadores.className).not.toContain("lista-compacta");
  expect(jogadores.getAttribute("data-colunas")).toBe("2");
  expect(jogadores.querySelectorAll(".lista-nome")).toHaveLength(13);
});

test("ÚLTIMOS VENCEDORES com dividido", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  disputar("r1", { ana: t(287), pedro: t(287) });
  fazer(ORG, { tipo: "dividirEmpate" });
  escalar(["ana"]);
  const ultimos = lista("ÚLTIMOS VENCEDORES");
  expect(ultimos.textContent).toContain("Ana e Pedro");
  expect(screen.queryByRole("list", { name: "ÚLTIMO VENCEDOR" })).toBeNull();
});

test("CEN-30 · na rodada, já apertou sem tempo", async () => {
  jogoCom(["ana", "pedro", "maria"]);
  await abrirTelao();
  escalar(["ana", "pedro", "maria"]);
  jogar("r1");
  fazer(quem("maria"), { tipo: "desconectou" });
  responder("ana", "r1", t(312));
  expect(screen.getByText("RODADA 1")).toBeDefined();
  expect(screen.getByText("VALENDO!")).toBeDefined();
  expect(screen.getByText("Ana × Pedro × Maria")).toBeDefined();
  expect(document.body.textContent).not.toContain("JÁ APERTARAM");
  const escalados = lista("JOGADORES");
  const linhas = [...escalados.querySelectorAll("li")].map((li) => li.textContent);
  expect(linhas).toEqual(["AnaJá apertou", "PedroAguardando", "MariaOffline"]);
  // nenhum tempo na tela
  expect(document.body.textContent).not.toMatch(/\d,\d{3}/);
  expect(document.querySelector(".lista-valor")).toBeNull();
});

test("telão aberto depois do fim não toca vitória nem solta confete", async () => {
  jogoCom(["ana", "pedro"]);
  disputar("r1", { ana: t(312), pedro: t(400) }, false);
  liberado = true;
  await abrirTelao();
  // resultado direto, sem pausa
  expect(titulos()).toEqual(["ANA VENCEU!"]);
  await act(async () => {});
  expect(sons).toEqual([]);
  expect(sonda.confetes).toBe(0);
});

test("CEN-53 · rufar na pausa e vitória na revelação, depois de LIGAR SOM", async () => {
  jogoCom(["ana", "maria", "pedro"]);
  const usuario = await abrirTelao();
  await usuario.click(screen.getByRole("button", { name: "LIGAR SOM" }));
  expect(screen.queryByRole("button", { name: "LIGAR SOM" })).toBeNull();
  expect(screen.getByRole("button", { name: "DESLIGAR SOM" })).toBeDefined();
  escalar(["ana", "maria", "pedro"]);
  jogar("r1");
  // o verde não tem som, nem quem apertou
  responder("ana", "r1", t(312));
  responder("maria", "r1", t(540));
  expect(sons).toEqual([]);
  relogioFalso();
  responder("pedro", "r1", Q);
  expect(titulos()).toEqual(["E O VENCEDOR É…"]);
  expect(sons).toEqual(["rufar"]);
  expect(sonda.confetes).toBe(0);
  passar(PAUSA_MS - 1);
  expect(titulos()).toEqual(["E O VENCEDOR É…"]);
  passar(1);
  expect(titulos()).toEqual(["ANA VENCEU!"]);
  expect(sons).toEqual(["rufar", "vitoria"]);
  expect(sonda.audio).toEqual(["liberado", "liberado"]);
  expect(sonda.confetes).toBe(1);
  // o tempo do vencedor, com avatar
  expect(document.querySelector(".mensagem-figura svg, .mensagem-figura img")).not.toBeNull();
  expect(document.querySelector(".mensagem")?.textContent).toContain("0,312");
  // ordem de chegada sem tempos, QUEIMOU por último
  const ordem = lista("ORDEM DE CHEGADA");
  const linhas = [...ordem.querySelectorAll("li")].map((li) => li.textContent);
  expect(linhas).toEqual(["1ºAna", "2ºMaria", "PedroQUEIMOU"]);
  expect(ordem.querySelector(".lista-valor")).toBeNull();
  // um retrato novo não repete
  fazer(quem("maria"), { tipo: "desconectou" });
  passar(PAUSA_MS);
  expect(sons).toEqual(["rufar", "vitoria"]);
  expect(sonda.confetes).toBe(1);
});

test("o efeito da virada para dividido compara com o retrato anterior", async () => {
  jogoCom(["ana", "pedro"]);
  // aberto já com o empate pendente: memória nova, sem pausa
  disputar("r1", { ana: t(300), pedro: t(300) }, false);
  await abrirTelao();
  expect(titulos()).toEqual(["EMPATE!"]);
  expect(sons).toEqual([]);
  fazer(ORG, { tipo: "dividirEmpate" });
  expect(titulos()).toEqual(["ANA E PEDRO VENCERAM!"]);
  expect(sons).toEqual(["vitoria"]);
  expect(sonda.confetes).toBe(1);
});

test("vitória na virada para dividido", async () => {
  jogoCom(["ana", "pedro", "bia"]);
  await abrirTelao();
  relogioFalso();
  disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
  expect(sons).toEqual(["rufar"]);
  passar(PAUSA_MS);
  expect(titulos()).toEqual(["EMPATE!"]);
  expect(apoios()).toEqual(["Ana e Pedro · O organizador vai decidir"]);
  // empate pendente: sem vitória nem confete
  expect(sons).toEqual(["rufar"]);
  expect(sonda.confetes).toBe(0);
  fazer(ORG, { tipo: "dividirEmpate" });
  expect(titulos()).toEqual(["ANA E PEDRO VENCERAM!"]);
  expect(sons).toEqual(["rufar", "vitoria"]);
  expect(sonda.confetes).toBe(1);
});

test("dividido durante a pausa toca a vitória uma vez, na revelação", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  relogioFalso();
  disputar("r1", { ana: t(300), pedro: t(300) });
  fazer(ORG, { tipo: "dividirEmpate" });
  // como na main: o telão diz "E O VENCEDOR É…" em qualquer resultado
  expect(titulos()).toEqual(["E O VENCEDOR É…"]);
  expect(sons).toEqual(["rufar"]);
  passar(PAUSA_MS);
  expect(titulos()).toEqual(["ANA E PEDRO VENCERAM!"]);
  expect(sons).toEqual(["rufar", "vitoria"]);
  expect(sonda.confetes).toBe(1);
});

test("a virada para dividido depois de uma reconexão não toca", async () => {
  jogoCom(["ana", "pedro"]);
  disputar("r1", { ana: t(300), pedro: t(300) }, false);
  await abrirTelao();
  // a conexão cai e volta: o dividido chega no primeiro retrato da conexão nova
  const primeira = WebSocketFalso.ultima();
  act(() => primeira.fecharDoServidor(1006));
  fazer(ORG, { tipo: "dividirEmpate" }, false);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(2), { timeout: 3000 });
  const segunda = WebSocketFalso.ultima();
  act(() => segunda.abrir());
  await waitFor(() => expect(segunda.enviadas.length).toBeGreaterThan(0));
  ws = segunda;
  enviar();
  expect(titulos()).toEqual(["ANA E PEDRO VENCERAM!"]);
  expect(sons).toEqual([]);
  expect(sonda.confetes).toBe(0);
});

test("nada no empate pendente, no ninguém, na parada e no verde", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  relogioFalso();
  // ninguém: a pausa e o rufar, depois NINGUÉM VENCEU sem vitória
  disputar("r1", { ana: Q, pedro: Q });
  passar(PAUSA_MS);
  expect(titulos()).toEqual(["NINGUÉM VENCEU"]);
  expect(sons).toEqual(["rufar"]);
  // parada: sem pausa e sem som
  jogar("r2");
  fazer(ORG, { tipo: "parar" });
  expect(titulos()).toEqual(["RODADA PARADA"]);
  passar(PAUSA_MS);
  expect(sons).toEqual(["rufar"]);
  expect(sonda.confetes).toBe(0);
});

test("a faixa tem o par LIGAR | SOM DESLIGADO e TELA CHEIA, sem a frase do telão sem som", async () => {
  const html = document.documentElement as unknown as { requestFullscreen?: unknown };
  html.requestFullscreen = async () => {};
  try {
    jogoCom(["ana", "pedro"]);
    await abrirTelao();
    const ligar = screen.getByRole("button", { name: "LIGAR SOM" });
    // o mesmo par do celular, com a etiqueta do estado, na mesma faixa e no mesmo tamanho
    expect(ligar.closest(".telao-controles .acao-estado")).not.toBeNull();
    expect(screen.getByText("SOM DESLIGADO", { selector: ".sr-only" })).toBeDefined();
    const cheia = screen.getByRole("button", { name: "TELA CHEIA" });
    expect(cheia.closest(".telao-controles")).not.toBeNull();
    expect(ligar.className).toContain("tecla-preta");
    expect(cheia.className).toContain("tecla-cinza-clara");
    expect(ligar.className).toContain("tecla-m");
    expect(cheia.className).toContain("tecla-m");
    expect(document.body.textContent).not.toContain("O telão está sem som");
  } finally {
    delete html.requestFullscreen;
  }
});

test.each([false, true])(
  "tocar no par liga o som e vira DESLIGAR | SOM LIGADO (o gesto libera antes do click: %s)",
  async (libera) => {
    gestoLibera = libera;
    jogoCom(["ana", "pedro"]);
    const usuario = await abrirTelao();
    await usuario.click(screen.getByRole("button", { name: "LIGAR SOM" }));
    expect(screen.getByRole("button", { name: "DESLIGAR SOM" })).toBeDefined();
    expect(screen.getByText("SOM LIGADO", { selector: ".sr-only" })).toBeDefined();
    expect(liberado).toBe(true);
  },
);

test("pelo teclado, o par também liga quando o gesto libera antes do click", async () => {
  gestoLibera = true;
  jogoCom(["ana", "pedro"]);
  const usuario = await abrirTelao();
  screen.getByRole("button", { name: "LIGAR SOM" }).focus();
  await usuario.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "DESLIGAR SOM" })).toBeDefined();
});

test("TELA CHEIA chama requestFullscreen e some em tela cheia", async () => {
  const html = document.documentElement as unknown as { requestFullscreen?: unknown };
  let cheia: Element | null = null;
  Object.defineProperty(document, "fullscreenElement", { get: () => cheia, configurable: true });
  const pedir = vi.fn(async () => {
    cheia = document.documentElement;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  html.requestFullscreen = pedir;
  try {
    jogoCom(["ana", "pedro"]);
    const usuario = await abrirTelao();
    await usuario.click(screen.getByRole("button", { name: "TELA CHEIA" }));
    expect(pedir).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "TELA CHEIA" })).toBeNull());
    act(() => {
      cheia = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(screen.getByRole("button", { name: "TELA CHEIA" })).toBeDefined();
  } finally {
    delete html.requestFullscreen;
    delete (document as { fullscreenElement?: unknown }).fullscreenElement;
  }
});

test("sem a Fullscreen API, TELA CHEIA não aparece", async () => {
  expect(typeof document.documentElement.requestFullscreen).not.toBe("function");
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  expect(screen.queryByRole("button", { name: "TELA CHEIA" })).toBeNull();
});

test("um gesto fora da tecla que libera o áudio também troca a tecla", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  act(() => {
    liberado = true;
    for (const o of ouvintes) o();
  });
  expect(screen.getByRole("button", { name: "DESLIGAR SOM" })).toBeDefined();
});

test("mudo silencia", async () => {
  jogoCom(["ana", "pedro"]);
  liberado = true;
  const usuario = await abrirTelao();
  await usuario.click(screen.getByRole("button", { name: "DESLIGAR SOM" }));
  expect(screen.getByRole("button", { name: "LIGAR SOM" })).toBeDefined();
  relogioFalso();
  disputar("r1", { ana: t(300), pedro: t(400) });
  passar(PAUSA_MS);
  expect(titulos()).toEqual(["ANA VENCEU!"]);
  expect(sons).toEqual([]);
});

test("pede o Wake Lock e pede de novo ao voltar a ficar visível", async () => {
  const travas: { release: ReturnType<typeof vi.fn> }[] = [];
  const pedido = vi.fn(async () => {
    const trava = {
      release: vi.fn(async () => {}),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    travas.push(trava);
    return trava;
  });
  Object.defineProperty(navigator, "wakeLock", { value: { request: pedido }, configurable: true });
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  await act(async () => {});
  expect(pedido).toHaveBeenCalledTimes(1);
  mudarVisibilidade("hidden");
  // o telão oculto não suspende a conexão
  expect(WebSocketFalso.ultima().fechadoCom).toBeUndefined();
  mudarVisibilidade("visible");
  await act(async () => {});
  expect(pedido).toHaveBeenCalledTimes(2);
});

test("CEN-54 · fim com só o melhor da noite", async () => {
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  disputar("r1", { ana: t(312), pedro: t(400) }, false);
  disputar("r2", { ana: t(500), pedro: t(280) }, false);
  disputar("r3", { ana: t(250), pedro: t(600) }, false);
  fazer(ORG, { tipo: "encerrar" });
  expect(titulos()).toEqual(["FIM DE JOGO!"]);
  expect(document.querySelector(".telao-campeao-nome")?.textContent).toBe("Ana");
  const placar = lista("PLACAR");
  const linhas = [...placar.querySelectorAll("li")].map((li) => li.textContent);
  expect(linhas).toEqual(["1ºAna2 vitórias", "2ºPedro1 vitória"]);
  expect(placar.querySelector(".lista-valor")).toBeNull();
  // o melhor tempo da noite numa linha só (DT-15)
  expect(screen.getByText("MELHOR TEMPO DA NOITE · Ana · 0,250")).toBeDefined();
  // sem teclas de jogo: só o som
  expect(screen.getAllByRole("button")).toHaveLength(1);
});

test("FIM do telão mostra 1º, 1º, 3º", async () => {
  jogoCom(["ana", "bia", "caio"]);
  await abrirTelao();
  // Ana e Bia: uma vitória cada, no mesmo tempo; o telão não recebe tempo nenhum (D-26)
  disputar("r1", { ana: t(300), caio: t(900) }, false);
  disputar("r2", { bia: t(300), caio: t(900) }, false);
  fazer(ORG, { tipo: "encerrar" });
  const linhas = [...lista("PLACAR").querySelectorAll("li")].map((li) => li.textContent);
  expect(linhas).toEqual(["1ºAna1 vitória", "1ºBia1 vitória", "3ºCaio0 vitórias"]);
});

test("o telão não mostra o aviso na revelação", async () => {
  marcarVersaoNova();
  const versaoNova = "Tem versão nova do Botão da Vez.";
  jogoCom(["ana", "pedro"]);
  await abrirTelao();
  expect(screen.getByText(versaoNova, { selector: ".aviso-texto" })).toBeDefined();
  escalar(["ana", "pedro"]);
  jogar("r1");
  expect(screen.queryByText(versaoNova, { selector: ".aviso-texto" })).toBeNull();
  responder("ana", "r1", t(312));
  relogioFalso();
  responder("pedro", "r1", Q);
  // a pausa "E O VENCEDOR É…": a rodada acabou, mas a revelação ainda ocupa o telão
  expect(titulos()).toEqual(["E O VENCEDOR É…"]);
  expect(screen.queryByText(versaoNova, { selector: ".aviso-texto" })).toBeNull();
  passar(PAUSA_MS);
  expect(titulos()).toEqual(["ANA VENCEU!"]);
  expect(screen.getByText(versaoNova, { selector: ".aviso-texto" })).toBeDefined();
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

// ── T11 do telão (spec E6 §6.6) ──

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

async function primeiroSocket(): Promise<WebSocketFalso> {
  for (let i = 0; i < 100 && WebSocketFalso.instancias.length === 0; i++) await andar(50);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  return WebSocketFalso.ultima();
}

test("T11 no telão com o texto do computador", async () => {
  relogioDoPrazo();
  montar();
  await primeiroSocket();
  await andar(9_000);
  expect(titulos()).not.toContain("SEM CONEXÃO");
  expect(screen.getByText("Carregando…")).toBeDefined();
  await andar(1_000);
  expect(titulos()).toEqual(["SEM CONEXÃO"]);
  expect(apoios()).toEqual([
    "Confere a internet deste computador. O jogo volta sozinho quando a internet voltar.",
  ]);
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  expect(screen.getByRole("button", { name: "TENTAR AGORA" })).toBeDefined();
  // o primeiro retrato tira a T11 (o socket de agora: o `partysocket` desistiu dos que não abriram)
  jogoCom(["ana", "pedro"]);
  const atual = WebSocketFalso.ultima();
  act(() => atual.abrir());
  ws = atual;
  enviar();
  expect(titulos()).not.toContain("SEM CONEXÃO");
  expect(screen.getByRole("heading", { level: 1, name: "Natal 2026" })).toBeDefined();
});

test("link inválido continua depois de 10 s", async () => {
  relogioDoPrazo();
  montar();
  const atual = await primeiroSocket();
  act(() => atual.abrir());
  act(() => atual.fecharDoServidor(FECHAMENTO.naoExiste));
  await andar(10_000);
  expect(screen.getByText(LINK_INVALIDO)).toBeDefined();
  expect(titulos()).not.toContain("SEM CONEXÃO");
  expect(screen.queryByRole("button", { name: "TENTAR AGORA" })).toBeNull();
});
