import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { esquecerMemorias, memoriaDe } from "./memoriaDaPagina.ts";
import { PAUSA_REVELACAO_MS, useRevelacao } from "./useRevelacao.ts";

const CODIGO = "K7M4Q";

function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function montar(p: { rodadaId?: string; comPausa?: boolean } = {}) {
  const aoComecar = vi.fn();
  const aoRevelar = vi.fn();
  const props = { rodadaId: p.rodadaId ?? "r1", comPausa: p.comPausa ?? true };
  const usar = (q: { rodadaId: string; comPausa: boolean }) =>
    useRevelacao({ memoria: memoriaDe(CODIGO), ...q, aoComecar, aoRevelar });
  const montado = renderHook(usar, { initialProps: props });
  return { aoComecar, aoRevelar, ...montado, usar, props };
}

beforeEach(() => {
  esquecerMemorias();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
  esquecerMemorias();
});

test("com pausa, aoComecar na hora e aoRevelar no fim", () => {
  const m = montar();
  expect(m.result.current.emPausa).toBe(true);
  expect(m.aoComecar).toHaveBeenCalledOnce();
  expect(m.aoRevelar).not.toHaveBeenCalled();

  avancar(PAUSA_REVELACAO_MS - 1);
  expect(m.result.current.emPausa).toBe(true);
  expect(m.aoRevelar).not.toHaveBeenCalled();

  avancar(1);
  expect(m.result.current.emPausa).toBe(false);
  expect(m.aoRevelar).toHaveBeenCalledOnce();
  expect(m.aoComecar).toHaveBeenCalledOnce();
  expect(memoriaDe(CODIGO).reveladas.has("r1")).toBe(true);
});

test("remontar no meio não reinicia a pausa nem repete o aoComecar", () => {
  const m = montar();
  avancar(1000);
  m.unmount();

  const de2 = renderHook(m.usar, { initialProps: m.props });
  expect(de2.result.current.emPausa).toBe(true);
  avancar(PAUSA_REVELACAO_MS - 1000 - 1);
  expect(de2.result.current.emPausa).toBe(true);
  avancar(1);
  expect(de2.result.current.emPausa).toBe(false);
  expect(m.aoComecar).toHaveBeenCalledOnce();
  expect(m.aoRevelar).toHaveBeenCalledOnce();
});

test("sem pausa, aoRevelar não roda", () => {
  const m = montar({ comPausa: false });
  expect(m.result.current.emPausa).toBe(false);
  avancar(PAUSA_REVELACAO_MS * 2);
  expect(m.result.current.emPausa).toBe(false);
  expect(m.aoComecar).not.toHaveBeenCalled();
  expect(m.aoRevelar).not.toHaveBeenCalled();
  expect(memoriaDe(CODIGO).reveladas.has("r1")).toBe(false);
  expect(memoriaDe(CODIGO).inicioRevelacao.has("r1")).toBe(false);
});

test("aoRevelar uma vez só por rodada", () => {
  const m = montar();
  avancar(PAUSA_REVELACAO_MS);
  expect(m.aoRevelar).toHaveBeenCalledOnce();

  // retrato novo da mesma rodada e remontagem depois da revelação: nada se repete
  m.rerender({ ...m.props });
  m.unmount();
  const de2 = renderHook(m.usar, { initialProps: m.props });
  expect(de2.result.current.emPausa).toBe(false);
  avancar(PAUSA_REVELACAO_MS * 2);
  expect(m.aoComecar).toHaveBeenCalledOnce();
  expect(m.aoRevelar).toHaveBeenCalledOnce();

  // a rodada seguinte tem a sua pausa
  de2.rerender({ rodadaId: "r2", comPausa: true });
  expect(de2.result.current.emPausa).toBe(true);
  expect(m.aoComecar).toHaveBeenCalledTimes(2);
  avancar(PAUSA_REVELACAO_MS);
  expect(de2.result.current.emPausa).toBe(false);
  expect(m.aoRevelar).toHaveBeenCalledTimes(2);
});
