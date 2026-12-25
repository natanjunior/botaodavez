import { TOKEN_VALIDO } from "@bdv/domain";
import { expect, test } from "vitest";
import { aleatorioSeguro, novoSegredo } from "./aleatorio.ts";

test("aleatorioSeguro fica em [0,1)", () => {
  for (let i = 0; i < 1000; i++) {
    const n = aleatorioSeguro();
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(1);
  }
});

test("novoSegredo tem 22 caracteres base64url", () => {
  const segredo = novoSegredo();
  expect(segredo).toMatch(TOKEN_VALIDO);
  expect(novoSegredo()).not.toBe(segredo);
});
