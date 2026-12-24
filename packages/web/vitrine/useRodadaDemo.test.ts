import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRodadaDemo } from "./useRodadaDemo";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
      "Date",
    ],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const QUADRO = 16;

function abrir(sorteio = 0) {
  const { result, unmount } = renderHook(() => useRodadaDemo({ sorteio: () => sorteio }));
  return {
    agora: () => result.current,
    jogar: () => act(() => result.current.jogar()),
    apertar: (instanteMs: number) => act(() => result.current.apertar(instanteMs)),
    passar: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    unmount,
  };
}

/** Anda de 1 em 1 ms até o verde e devolve o instante exato em que ele entrou. */
function irAteOVerde(rodada: ReturnType<typeof abrir>): number {
  for (let ms = 0; ms < 4000; ms++) {
    if (rodada.agora().estado === "verde") return performance.now();
    rodada.passar(1);
  }
  throw new Error("o verde não entrou");
}

test.each([
  [0, 1500],
  [1, 3500],
])(
  "amarelo dura 1500 ms com sorteio 0 e 3500 ms com sorteio 1 (sorteio %i)",
  (sorteio, duracao) => {
    const rodada = abrir(sorteio);
    expect(rodada.agora().estado).toBe("espera");
    rodada.jogar();
    expect(rodada.agora().estado).toBe("amarelo");
    rodada.passar(duracao - 1);
    expect(rodada.agora().estado).toBe("amarelo");
    rodada.passar(1 + QUADRO);
    expect(rodada.agora().estado).toBe("verde");
  },
);

test("apertar no amarelo queima", () => {
  const rodada = abrir();
  rodada.jogar();
  rodada.passar(500);
  rodada.apertar(performance.now());
  expect(rodada.agora()).toMatchObject({ estado: "queimou", tempoMs: null });
  rodada.passar(20_000);
  expect(rodada.agora().estado).toBe("queimou");
});

test("CEN-31 · 40 ms no verde vale", () => {
  const rodada = abrir();
  rodada.jogar();
  const inicio = irAteOVerde(rodada);
  rodada.apertar(inicio + 40);
  expect(rodada.agora()).toMatchObject({ estado: "venceu", tempoMs: 40 });
});

test("sem apertar por 10 s vira não apertou", () => {
  const rodada = abrir();
  rodada.jogar();
  irAteOVerde(rodada);
  rodada.passar(9_999);
  expect(rodada.agora().estado).toBe("verde");
  rodada.passar(1);
  expect(rodada.agora()).toMatchObject({ estado: "naoApertou", tempoMs: null });
});

test("segundo toque não muda o tempo", () => {
  const rodada = abrir();
  rodada.jogar();
  const inicio = irAteOVerde(rodada);
  act(() => {
    rodada.agora().apertar(inicio + 200);
    rodada.agora().apertar(inicio + 300);
  });
  rodada.apertar(inicio + 400);
  expect(rodada.agora()).toMatchObject({ estado: "venceu", tempoMs: 200 });
});

test("jogar no meio da rodada não cria outra", () => {
  const rodada = abrir();
  rodada.jogar();
  rodada.passar(1000);
  rodada.jogar();
  expect(vi.getTimerCount()).toBe(1);
  rodada.passar(500 + QUADRO);
  expect(rodada.agora().estado).toBe("verde");
  rodada.jogar();
  expect(rodada.agora().estado).toBe("verde");
  expect(vi.getTimerCount()).toBe(1);
});

test("depois do resultado dá para jogar de novo, sem o tempo anterior", () => {
  const rodada = abrir();
  rodada.jogar();
  rodada.apertar(irAteOVerde(rodada) + 250);
  rodada.jogar();
  expect(rodada.agora()).toMatchObject({ estado: "amarelo", tempoMs: null });
});

test("desmontar limpa os temporizadores", () => {
  const rodada = abrir();
  rodada.jogar();
  rodada.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
