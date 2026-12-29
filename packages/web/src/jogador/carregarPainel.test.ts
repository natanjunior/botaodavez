import { afterEach, expect, test, vi } from "vitest";
import { carregarPainel, criarCarregador } from "./carregarPainel.ts";

// o módulo de verdade puxa o Radix, os avatares e a `Confirmacao`: só o caminho do import importa
vi.mock("./PainelJogador.tsx", () => ({ PainelJogador: () => null }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("duas chamadas dividem o mesmo import", async () => {
  const modulo = { nome: "painel" };
  const importar = vi.fn(async () => modulo);
  const { carregar } = criarCarregador(importar);
  const a = carregar();
  const b = carregar();
  expect(a).toBe(b);
  expect(await a).toBe(modulo);
  await carregar();
  expect(importar).toHaveBeenCalledTimes(1);
});

test("uma falha deixa a próxima chamada tentar de novo", async () => {
  const modulo = { nome: "painel" };
  const importar = vi
    .fn<() => Promise<typeof modulo>>()
    .mockRejectedValueOnce(new Error("pedaço não veio"))
    .mockResolvedValueOnce(modulo);
  const { carregar } = criarCarregador(importar);
  await expect(carregar()).rejects.toThrow("pedaço não veio");
  expect(await carregar()).toBe(modulo);
  expect(importar).toHaveBeenCalledTimes(2);
});

test("preCarregarPainel usa requestIdleCallback e cai no setTimeout sem ele", async () => {
  // com o requestIdleCallback: o import sai quando a página fica ociosa, e a falha é engolida
  const ocioso = vi.fn((f: () => void) => {
    f();
    return 1;
  });
  vi.stubGlobal("requestIdleCallback", ocioso);
  const falha = vi.fn(async () => {
    throw new Error("pedaço não veio");
  });
  criarCarregador(falha).preCarregar();
  expect(ocioso).toHaveBeenCalledTimes(1);
  expect(falha).toHaveBeenCalledTimes(1);
  await Promise.resolve();

  // sem ele: um setTimeout de 2 s
  vi.stubGlobal("requestIdleCallback", undefined);
  vi.useFakeTimers();
  const espera = vi.spyOn(globalThis, "setTimeout");
  const importar = vi.fn(async () => ({}));
  criarCarregador(importar).preCarregar();
  expect(espera).toHaveBeenCalledWith(expect.any(Function), 2000);
  expect(importar).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2000);
  expect(importar).toHaveBeenCalledTimes(1);
});

test("carregarPainel resolve o módulo do PainelJogador", async () => {
  const m = await carregarPainel();
  expect(typeof m.PainelJogador).toBe("function");
  expect(await carregarPainel()).toBe(m);
});
