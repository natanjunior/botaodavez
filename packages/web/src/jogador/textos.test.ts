import { expect, test } from "vitest";
import * as textos from "./textos.ts";

test("vaoDisputar com 2 e com 6 nomes", () => {
  expect(textos.vaoDisputar(["Ana", "Pedro"])).toBe("Ana × Pedro vão disputar");
  expect(textos.vaoDisputar(["Ana", "Pedro", "Bia", "Caio", "Duda", "Edu"])).toBe(
    "Ana, Pedro e mais 4 vão disputar",
  );
});

test("os textos revertidos são os da main (spec R2 5.11)", () => {
  expect(textos.TROCAR_DEPOIS).toBe("Dá para trocar depois da rodada");
  expect(textos.MEU_TEMPO).toBe("MEU TEMPO");
  expect(textos).not.toHaveProperty("SAIR_DEPOIS");
  expect(textos).not.toHaveProperty("NAVEGADOR_EMBUTIDO");
});
