import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sonda } from "./sonda.ts";
import { criarTocador, type Som } from "./sons.ts";

type Ponto = [como: "set" | "linear" | "exponencial", valor: number, quando: number];

class ParametroFalso {
  pontos: Ponto[] = [];
  setValueAtTime(valor: number, quando: number) {
    this.pontos.push(["set", valor, quando]);
  }
  linearRampToValueAtTime(valor: number, quando: number) {
    this.pontos.push(["linear", valor, quando]);
  }
  exponentialRampToValueAtTime(valor: number, quando: number) {
    this.pontos.push(["exponencial", valor, quando]);
  }
}

class GanhoFalso {
  gain = new ParametroFalso();
  destino: unknown = null;
  connect(destino: unknown) {
    this.destino = destino;
    return destino;
  }
}

class OsciladorFalso {
  type = "sine";
  frequency = new ParametroFalso();
  ganho: GanhoFalso | null = null;
  inicio = Number.NaN;
  fim = Number.NaN;
  connect(ganho: GanhoFalso) {
    this.ganho = ganho;
    return ganho;
  }
  start(quando: number) {
    this.inicio = quando;
  }
  stop(quando: number) {
    this.fim = quando;
  }
}

class ContextoFalso {
  state = "suspended";
  currentTime = 0;
  destination = {};
  osciladores: OsciladorFalso[] = [];
  /** O iPhone só retoma dentro de um gesto válido: o teste decide quando o `resume` pega. */
  resume = vi.fn(async () => {});
  createOscillator() {
    const oscilador = new OsciladorFalso();
    this.osciladores.push(oscilador);
    return oscilador;
  }
  createGain() {
    return new GanhoFalso();
  }
}

const comoContexto = (falso: ContextoFalso) => falso as unknown as AudioContext;

/** Troca o `AudioContext` da página e devolve os contextos que nascerem. */
function instalarAudio(estado = "suspended"): ContextoFalso[] {
  const contextos: ContextoFalso[] = [];
  vi.stubGlobal(
    "AudioContext",
    class extends ContextoFalso {
      constructor() {
        super();
        this.state = estado;
        contextos.push(this);
      }
    },
  );
  return contextos;
}

/** O tocador da página é um só por módulo: cada teste que o usa carrega um módulo novo. */
function carregarPagina() {
  vi.resetModules();
  return import("./sons.ts");
}

function novaSonda(): Sonda {
  return { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "visibilityState");
  delete window.__bdvSonda;
});

function tocarEColher(som: Som) {
  const contexto = new ContextoFalso();
  contexto.state = "running";
  contexto.currentTime = 10;
  const tocador = criarTocador({ criarContexto: () => comoContexto(contexto) });
  tocador.desbloquear();
  tocador.tocar(som);
  for (const oscilador of contexto.osciladores) {
    expect(oscilador.ganho?.destino).toBe(contexto.destination);
  }
  // tempos contados do começo do som, arredondados para fugir do ponto flutuante
  const t = (quando: number) => Math.round((quando - 10) * 1000) / 1000;
  const pontos = (p: ParametroFalso) => p.pontos.map(([como, v, q]) => [como, v, t(q)]);
  return contexto.osciladores.map((o) => ({
    tipo: o.type,
    inicio: t(o.inicio),
    fim: t(o.fim),
    frequencia: pontos(o.frequency),
    ganho: pontos((o.ganho as GanhoFalso).gain),
  }));
}

/** Nota de frequência fixa com o envelope do plano. */
function nota(tipo: string, hz: number, inicio: number, fim: number) {
  return {
    tipo,
    inicio,
    fim,
    frequencia: [["set", hz, inicio]],
    ganho: envelope(inicio, fim),
  };
}

function envelope(inicio: number, fim: number) {
  return [
    ["set", 0, inicio],
    ["linear", 0.2, Math.round((inicio + 0.01) * 1000) / 1000],
    ["exponencial", 0.001, fim],
  ];
}

test("escalado, queimou e ganhou têm os timbres do plano e duram menos de 1 s", () => {
  const escalado = tocarEColher("escalado");
  const queimou = tocarEColher("queimou");
  const ganhou = tocarEColher("ganhou");

  expect(escalado).toEqual([nota("square", 523.25, 0, 0.12), nota("square", 783.99, 0.12, 0.3)]);
  expect(queimou).toEqual([
    {
      tipo: "sawtooth",
      inicio: 0,
      fim: 0.35,
      frequencia: [
        ["set", 220, 0],
        ["exponencial", 110, 0.35],
      ],
      ganho: envelope(0, 0.35),
    },
  ]);
  expect(ganhou).toEqual([
    nota("triangle", 523.25, 0, 0.1),
    nota("triangle", 659.25, 0.1, 0.2),
    nota("triangle", 783.99, 0.2, 0.3),
    nota("triangle", 1046.5, 0.3, 0.6),
  ]);
  for (const notas of [escalado, queimou, ganhou]) {
    expect(Math.max(...notas.map((n) => n.fim))).toBeLessThan(1);
  }
});

test("o contexto só nasce no primeiro desbloquear", () => {
  const contexto = new ContextoFalso();
  const criarContexto = vi.fn(() => comoContexto(contexto));
  const tocador = criarTocador({ criarContexto });
  tocador.tocar("escalado");
  tocador.retomar();
  expect(criarContexto).not.toHaveBeenCalled();
  tocador.desbloquear();
  tocador.desbloquear();
  expect(criarContexto).toHaveBeenCalledTimes(1);
});

test("o desbloqueio da página vale no pointerup, touchend, click e keydown", async () => {
  const contextos = instalarAudio();
  const { tocadorDaPagina } = await carregarPagina();
  const ouvir = vi.spyOn(document, "addEventListener");
  expect(tocadorDaPagina()).toBe(tocadorDaPagina());
  expect(contextos).toHaveLength(0);

  // o `pointerdown` fica para o mouse; os outros são os que ativam com o dedo
  const eventos = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
  for (const evento of eventos) {
    expect(ouvir).toHaveBeenCalledWith(evento, expect.any(Function), {
      capture: true,
      passive: true,
    });
  }
  ouvir.mockRestore();

  eventos.forEach((evento, i) => {
    document.body.dispatchEvent(new Event(evento, { bubbles: true }));
    expect(contextos).toHaveLength(1);
    expect(contextos[0]?.resume).toHaveBeenCalledTimes(i + 1);
  });

  const contexto = contextos[0] as ContextoFalso;
  contexto.state = "running";
  for (const evento of eventos) document.body.dispatchEvent(new Event(evento, { bubbles: true }));
  expect(contexto.resume).toHaveBeenCalledTimes(eventos.length);

  // o iPhone volta interrompido: retoma ao ficar visível
  contexto.state = "interrupted";
  mudarVisibilidade("hidden");
  expect(contexto.resume).toHaveBeenCalledTimes(eventos.length);
  mudarVisibilidade("visible");
  expect(contexto.resume).toHaveBeenCalledTimes(eventos.length + 1);
});

test("retomar chama resume quando o contexto não está running", () => {
  const contexto = new ContextoFalso();
  const tocador = criarTocador({ criarContexto: () => comoContexto(contexto) });
  tocador.desbloquear();
  contexto.resume.mockClear();

  for (const estado of ["interrupted", "suspended"]) {
    contexto.state = estado;
    tocador.retomar();
    tocador.desbloquear();
    tocador.tocar("queimou");
  }
  expect(contexto.resume).toHaveBeenCalledTimes(6);
  expect(contexto.osciladores).toHaveLength(0);

  contexto.state = "running";
  tocador.retomar();
  tocador.desbloquear();
  expect(contexto.resume).toHaveBeenCalledTimes(6);
});

test("CEN-53 · mudo silencia e é lembrado", async () => {
  const contextos = instalarAudio("running");
  window.__bdvSonda = novaSonda();
  const { tocadorDaPagina, useSons } = await carregarPagina();
  const cabecalho = renderHook(() => useSons());
  const rodada = renderHook(() => useSons());
  tocadorDaPagina().desbloquear();
  expect(cabecalho.result.current.mudo).toBe(false);

  act(() => cabecalho.result.current.setMudo(true));
  expect(cabecalho.result.current.mudo).toBe(true);
  expect(rodada.result.current.mudo).toBe(true);
  rodada.result.current.tocar("ganhou");
  expect(contextos[0]?.osciladores).toHaveLength(0);
  expect(window.__bdvSonda.sons).toEqual([]);

  // lembrado no aparelho: a página recarregada já vem muda
  const recarregada = await carregarPagina();
  expect(renderHook(() => recarregada.useSons()).result.current.mudo).toBe(true);

  act(() => cabecalho.result.current.setMudo(false));
  expect(rodada.result.current.mudo).toBe(false);
  rodada.result.current.tocar("ganhou");
  expect(contextos[0]?.osciladores).toHaveLength(4);
});

test("sem Web Audio, ou com o construtor que lança, tocar não quebra", async () => {
  const criarContexto = vi.fn((): AudioContext => {
    throw new Error("sem áudio");
  });
  const tocador = criarTocador({ criarContexto });
  tocador.desbloquear();
  tocador.tocar("escalado");
  tocador.retomar();
  tocador.desbloquear();
  expect(criarContexto).toHaveBeenCalledTimes(1);

  // o jsdom não tem `AudioContext`
  expect("AudioContext" in globalThis).toBe(false);
  const { useSons } = await carregarPagina();
  const { result } = renderHook(() => useSons());
  document.body.dispatchEvent(new Event("click", { bubbles: true }));
  expect(() => result.current.tocar("queimou")).not.toThrow();
});

test("tocar registra o som na sonda", async () => {
  const { useSons } = await carregarPagina();
  const { result } = renderHook(() => useSons());
  // sem sonda, nada é criado
  result.current.tocar("escalado");
  expect(window.__bdvSonda).toBeUndefined();
  // com sonda, registra mesmo sem áudio
  window.__bdvSonda = novaSonda();
  result.current.tocar("escalado");
  result.current.tocar("queimou");
  result.current.tocar("ganhou");
  expect(window.__bdvSonda.sons).toEqual(["escalado", "queimou", "ganhou"]);
});
