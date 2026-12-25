import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  __zerarVersao,
  definirRegistro,
  INTERVALO_VERIFICAR_TIPO_MS,
  pedirVerificacao,
} from "./versao.ts";

function registroFalso() {
  const update = vi.fn(() => Promise.resolve());
  definirRegistro({ update } as unknown as ServiceWorkerRegistration);
  return update;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_000_000);
});

afterEach(() => {
  vi.useRealTimers();
  __zerarVersao();
});

test("sem registro, pedirVerificacao não faz nada", () => {
  expect(() => pedirVerificacao()).not.toThrow();
  // e não gasta a janela: o registro que chega depois verifica na hora
  const update = registroFalso();
  pedirVerificacao();
  expect(update).toHaveBeenCalledTimes(1);
});

test("pede o update no máximo uma vez por intervalo", () => {
  const update = registroFalso();
  pedirVerificacao();
  pedirVerificacao();
  vi.setSystemTime(1_000_000 + INTERVALO_VERIFICAR_TIPO_MS - 1);
  pedirVerificacao();
  expect(update).toHaveBeenCalledTimes(1);
  vi.setSystemTime(1_000_000 + INTERVALO_VERIFICAR_TIPO_MS);
  pedirVerificacao();
  expect(update).toHaveBeenCalledTimes(2);
});

test("update que falha não vira erro solto", async () => {
  const update = vi.fn(() => Promise.reject(new Error("sem rede")));
  definirRegistro({ update } as unknown as ServiceWorkerRegistration);
  pedirVerificacao();
  await Promise.resolve();
  expect(update).toHaveBeenCalledTimes(1);
});

test("o intervalo é de um minuto", () => {
  expect(INTERVALO_VERIFICAR_TIPO_MS).toBe(60_000);
});
