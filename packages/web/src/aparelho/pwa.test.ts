import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { __zerarPwaFalso, opcoesRecebidas } from "../teste/pwaRegisterFalso.ts";
import { INTERVALO_VERIFICAR_MS, registrarPwa } from "./pwa.ts";
import { __zerarVersao, atualizadorDaVersao, estadoDaVersao } from "./versao.ts";

beforeEach(() => {
  __zerarPwaFalso();
  __zerarVersao();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
});

function registroFalso() {
  const update = vi.fn(() => Promise.resolve());
  return { registro: { update } as unknown as ServiceWorkerRegistration, update };
}

test("registrarPwa espera o load", () => {
  vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
  registrarPwa();
  expect(opcoesRecebidas.registros).toBe(0);
  window.dispatchEvent(new Event("load"));
  expect(opcoesRecebidas.registros).toBe(1);
  expect(opcoesRecebidas.opcoes?.immediate).toBe(true);
  // o load só vale uma vez
  window.dispatchEvent(new Event("load"));
  expect(opcoesRecebidas.registros).toBe(1);
});

test("registrarPwa com a página já carregada registra na hora", () => {
  vi.spyOn(document, "readyState", "get").mockReturnValue("complete");
  registrarPwa();
  expect(opcoesRecebidas.registros).toBe(1);
});

test("onNeedRefresh marca a versão nova", () => {
  registrarPwa();
  expect(estadoDaVersao().disponivel).toBe(false);
  opcoesRecebidas.opcoes?.onNeedRefresh?.();
  expect(estadoDaVersao().disponivel).toBe(true);
});

test("confere versão nova a cada 30 min só com a página visível", () => {
  vi.useFakeTimers();
  const visibilidade = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  registrarPwa();
  const { registro, update } = registroFalso();
  opcoesRecebidas.opcoes?.onRegisteredSW?.("/sw.js", registro);

  vi.advanceTimersByTime(INTERVALO_VERIFICAR_MS);
  expect(update).not.toHaveBeenCalled();

  visibilidade.mockReturnValue("visible");
  vi.advanceTimersByTime(INTERVALO_VERIFICAR_MS - 1);
  expect(update).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(update).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(INTERVALO_VERIFICAR_MS);
  expect(update).toHaveBeenCalledTimes(2);
  expect(INTERVALO_VERIFICAR_MS).toBe(1_800_000);
});

test("sem registro do SW, nenhuma conferência", () => {
  vi.useFakeTimers();
  registrarPwa();
  opcoesRecebidas.opcoes?.onRegisteredSW?.("/sw.js", undefined);
  expect(() => vi.advanceTimersByTime(INTERVALO_VERIFICAR_MS)).not.toThrow();
});

test("o update que falha não vira erro solto", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  registrarPwa();
  const update = vi.fn(() => Promise.reject(new Error("sem rede")));
  opcoesRecebidas.opcoes?.onRegisteredSW?.("/sw.js", {
    update,
  } as unknown as ServiceWorkerRegistration);
  vi.advanceTimersByTime(INTERVALO_VERIFICAR_MS);
  await Promise.resolve();
  expect(update).toHaveBeenCalledTimes(1);
});

test("a função de atualizar do registro fica guardada", async () => {
  registrarPwa();
  expect(opcoesRecebidas.atualizacoes).toEqual([]);
  await atualizadorDaVersao()?.(true);
  expect(opcoesRecebidas.atualizacoes).toEqual([true]);
});
