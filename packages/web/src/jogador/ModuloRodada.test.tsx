import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ModuloRodada } from "./ModuloRodada.tsx";
import { esquecerMemorias, memoriaDe } from "./memoriaDaPagina.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const CODIGO = "K7M4Q";
const AMARELO_MS = 1500;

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

function retratoJogo(r: RodadaVisivel): RetratoJogo & { eu: string; rodada: RodadaVisivel } {
  return {
    tipo: "jogo",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    publico: "jogador",
    eu: "ana",
    jogadores: [
      {
        participacaoId: "ana",
        nome: "Ana",
        avatar: { estilo: "fun-emoji", semente: "Cocada" },
        presenca: "online",
        vistoPorUltimo: null,
      },
    ],
    pedidos: [],
    escalacao: ["ana", "pedro"],
    bloqueioJogar: null,
    empate: null,
    rodada: r,
    ultimosVencedores: [],
    placar: [],
  };
}

function montar(p: { foraDesta?: boolean; rodada?: Partial<RodadaVisivel> } = {}) {
  const r = rodada(p.rodada);
  // a chegada que o `aoRetrato` grava antes do render
  memoriaDe(CODIGO).chegadaDaRodada.set(r.id, performance.now());
  const enviar = vi.fn(() => true);
  const tocar = vi.fn();
  const modulo = (
    <ModuloRodada
      codigo={CODIGO}
      retrato={retratoJogo(r)}
      conexaoN={1}
      foraDesta={p.foraDesta ?? false}
      jogo={{ enviar, ultimaRecusa: null }}
      tocar={tocar}
    />
  );
  let desenhado = render(modulo);
  /** Sai da tela e volta, como ao navegar para fora e voltar, `foraMs` depois. */
  function remontar(foraMs: number) {
    desenhado.unmount();
    act(() => {
      vi.advanceTimersByTime(foraMs);
    });
    desenhado = render(modulo);
  }
  return { enviar, tocar, remontar };
}

const botao = () => screen.getByRole("button");

/** Um `pointerdown` com o carimbo `instante`, na base do `performance.now()`. */
function apertar(instante: number) {
  const evento = createEvent.pointerDown(botao(), { button: 0 });
  Object.defineProperty(evento, "timeStamp", { value: instante });
  fireEvent(botao(), evento);
}

function ateOVerde() {
  act(() => {
    vi.advanceTimersByTime(AMARELO_MS);
  });
  act(() => {
    vi.advanceTimersToNextFrame();
  });
}

beforeEach(() => {
  esquecerMemorias();
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
  esquecerMemorias();
});

test("CEN-25 · CEN-27 · ESPERA e depois JÁ!", () => {
  montar();
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  ateOVerde();
  expect(screen.getByRole("button", { name: "JÁ!" })).toBeDefined();
  expect(botao().className).toContain("botao-rodada-verde");
});

test("CEN-28 · o meu tempo aparece na hora com vírgula", () => {
  const { enviar } = montar();
  expect(screen.getByRole("img", { name: "MEU TEMPO: vazio" })).toBeDefined();
  ateOVerde();
  apertar(performance.now() + 312);
  expect(screen.getByRole("button", { name: "APERTOU" })).toBeDefined();
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,312" })).toBeDefined();
  expect(enviar).toHaveBeenCalledWith({
    tipo: "responder",
    rodadaId: "r1",
    resposta: { tipo: "tempo", ms: 312 },
  });
});

test("CEN-29 · queimou continua vermelho", () => {
  const { tocar } = montar();
  apertar(performance.now() + 100);
  expect(screen.getByRole("button", { name: "QUEIMOU!" }).className).toContain(
    "botao-rodada-queimou",
  );
  expect(tocar).toHaveBeenCalledWith("queimou");
  // o verde que viria não muda nada
  act(() => {
    vi.advanceTimersByTime(AMARELO_MS * 2);
  });
  expect(screen.getByRole("button", { name: "QUEIMOU!" })).toBeDefined();
});

test("CEN-41 · fora desta rodada mostra a mensagem e o botão NÃO APERTOU", () => {
  const { enviar } = montar({ foraDesta: true });
  expect(screen.getByText("Você ficou fora desta rodada")).toBeDefined();
  expect(screen.getByRole("button", { name: "NÃO APERTOU" })).toBeDefined();
  ateOVerde();
  apertar(performance.now() + 200);
  expect(screen.getByRole("button", { name: "NÃO APERTOU" })).toBeDefined();
  expect(enviar).not.toHaveBeenCalled();
});

test("recarregou depois de apertar não mostra fora desta rodada", () => {
  // página recém-aberta (foraDesta), mas o servidor já tem a minha resposta: APERTOU com ele (§6.6)
  montar({
    foraDesta: true,
    rodada: { respondeu: ["ana"], respostas: { ana: { tipo: "tempo", ms: 312 } } },
  });
  expect(screen.queryByText("Você ficou fora desta rodada")).toBeNull();
  expect(screen.getByRole("button", { name: "APERTOU" })).toBeDefined();
});

test("CEN-58 · ESPERA, JÁ! e APERTOU são textos distintos", () => {
  montar();
  const vistos = () => [
    botao().textContent,
    botao().querySelector("[data-simbolo]")?.getAttribute("data-simbolo"),
  ];
  const nomes = [vistos()];
  ateOVerde();
  nomes.push(vistos());
  apertar(performance.now() + 250);
  nomes.push(vistos());
  // texto e símbolo distintos, além da cor
  expect(nomes).toEqual([
    ["ESPERA", "mao"],
    ["JÁ!", "seta"],
    ["APERTOU", "certo"],
  ]);
});

test("o botão recebe o foco ao montar", () => {
  montar();
  expect(document.activeElement).toBe(botao());
});

test("remontar no verde usa o carimbo guardado e não mede menos", () => {
  const { enviar, remontar } = montar();
  ateOVerde();
  const verde = performance.now();
  remontar(300);
  // já volta verde: um toque antes do primeiro quadro não pode queimar
  expect(screen.getByRole("button", { name: "JÁ!" })).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(100);
  });
  apertar(verde + 400);
  expect(enviar).toHaveBeenCalledWith({
    tipo: "responder",
    rodadaId: "r1",
    resposta: { tipo: "tempo", ms: 400 },
  });
});

test("remontar no verde: o limite do não apertou conta do carimbo guardado", () => {
  const { enviar, remontar } = montar();
  ateOVerde();
  remontar(3000);
  act(() => {
    vi.advanceTimersByTime(7000);
  });
  expect(enviar).toHaveBeenCalledWith({
    tipo: "responder",
    rodadaId: "r1",
    resposta: { tipo: "naoApertou" },
  });
});
