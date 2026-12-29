import { expect, test } from "vitest";
import { confrontoComigo, vaoDisputar, venceramCompacto, venceuCompacto } from "./textos.ts";

test("vaoDisputar com 2 e com 6 nomes", () => {
  expect(vaoDisputar(["Ana", "Pedro"])).toBe("Ana × Pedro vão disputar");
  expect(vaoDisputar(["Ana", "Pedro", "Bia", "Caio", "Duda", "Edu"])).toBe(
    "Ana, Pedro e mais 4 vão disputar",
  );
});

test("confrontoComigo com 1, 3 e 6 outros", () => {
  expect(confrontoComigo(["Fer"])).toBe("Você × Fer");
  expect(confrontoComigo(["Fer", "Ana", "Bia"])).toBe("Você × Fer × Ana × Bia");
  expect(confrontoComigo(["Fer", "Ana", "Bia", "Caio", "Duda", "Edu"])).toBe("Você e mais 6");
});

test("venceuCompacto e venceramCompacto em maiúsculas com o valor", () => {
  expect(venceuCompacto("Fer", "0,254")).toBe("FER VENCEU! 0,254");
  expect(venceramCompacto(["Ana", "Pedro"], "0,300")).toBe("ANA E PEDRO VENCERAM! 0,300");
  expect(venceramCompacto(["Ana", "Pedro", "Bia"], "0,300")).toBe(
    "ANA, PEDRO E BIA VENCERAM! 0,300",
  );
});
