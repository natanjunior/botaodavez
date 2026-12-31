import { afterEach, expect, test, vi } from "vitest";
import { SEMENTES_SUGERIDAS, sortearSemente } from "./avatarInicial.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("sortearSemente usa getRandomValues e não randomUUID", () => {
  // Em http na rede local (celular do dev) o randomUUID não existe.
  const original = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
  Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
  const sorteio = vi.spyOn(crypto, "getRandomValues");
  try {
    expect(sortearSemente()).toMatch(/^[0-9a-z]{6,12}$/);
    expect(sorteio).toHaveBeenCalled();
  } finally {
    if (original) Object.defineProperty(crypto, "randomUUID", original);
    else Reflect.deleteProperty(crypto, "randomUUID");
  }
});

test("as sementes sugeridas são 11 e não se repetem", () => {
  expect(new Set(SEMENTES_SUGERIDAS).size).toBe(11);
});
