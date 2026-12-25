import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sonda } from "../aparelho/sonda.ts";
import { Confete } from "./Confete.tsx";

function ctxFalso() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: "",
  };
}

function reduzir(sim: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => ({
      matches: sim && consulta === "(prefers-reduced-motion: reduce)",
      media: consulta,
    })),
  );
}

let sonda: Sonda;
let ctx: ReturnType<typeof ctxFalso>;
let getContext: { mock: { calls: unknown[] } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  sonda = { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
  window.__bdvSonda = sonda;
  ctx = ctxFalso();
  getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(() => ctx as never);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, "__bdvSonda");
  vi.restoreAllMocks();
});

test("canvas fixo, escondido do leitor e sem pegar toque", () => {
  reduzir(false);
  const { container } = render(<Confete disparo={0} />);
  const canvas = container.querySelector("canvas");
  expect(canvas?.getAttribute("aria-hidden")).toBe("true");
  expect(canvas?.style.position).toBe("fixed");
  expect(canvas?.style.pointerEvents).toBe("none");
});

test("reduzir movimento não desenha", () => {
  reduzir(true);
  const { rerender } = render(<Confete disparo={0} />);
  rerender(<Confete disparo={1} />);
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(getContext).not.toHaveBeenCalled();
  expect(ctx.fillRect).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);
});

test("disparo novo começa e conta na sonda", () => {
  reduzir(false);
  // o valor da montagem não dispara: o ModuloResultado monta com o contador que já tinha
  const { rerender } = render(<Confete disparo={3} />);
  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(sonda.confetes).toBe(0);
  expect(ctx.fillRect).not.toHaveBeenCalled();

  rerender(<Confete disparo={4} />);
  expect(sonda.confetes).toBe(1);
  act(() => {
    vi.advanceTimersByTime(100);
  });
  // 120 papéis por quadro
  expect(ctx.fillRect.mock.calls.length % 120).toBe(0);
  expect(ctx.fillRect.mock.calls.length).toBeGreaterThan(0);

  // depois de ~2,5 s o laço para: nenhum quadro novo desenha
  act(() => {
    vi.advanceTimersByTime(2600);
  });
  const desenhados = ctx.fillRect.mock.calls.length;
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(ctx.fillRect.mock.calls.length).toBe(desenhados);

  // o mesmo valor de novo não recomeça; um maior, sim
  rerender(<Confete disparo={4} />);
  expect(sonda.confetes).toBe(1);
  rerender(<Confete disparo={5} />);
  expect(sonda.confetes).toBe(2);
});
