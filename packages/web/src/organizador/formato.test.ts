import { expect, test } from "vitest";
import { juntarNomes, rodadasDoJogo, vistoPorUltimo } from "./formato.ts";

test("D-77 · visto por último no mesmo dia", () => {
  const ms = new Date(2026, 11, 24, 21, 40).getTime();
  const agora = new Date(2026, 11, 24, 23, 5).getTime();
  expect(vistoPorUltimo(ms, agora)).toBe("visto por último às 21:40");
  const cedo = new Date(2026, 11, 24, 7, 5).getTime();
  expect(vistoPorUltimo(cedo, agora)).toBe("visto por último às 07:05");
});

test("D-77 · visto por último em outro dia", () => {
  const ms = new Date(2026, 11, 24, 21, 40).getTime();
  const agora = new Date(2026, 11, 25, 0, 10).getTime();
  expect(vistoPorUltimo(ms, agora)).toBe("visto por último em 24/12 às 21:40");
  const janeiro = new Date(2027, 0, 3, 9, 0).getTime();
  expect(vistoPorUltimo(new Date(2027, 0, 2, 9, 0).getTime(), janeiro)).toBe(
    "visto por último em 02/01 às 09:00",
  );
});

test("rodadas no singular e no plural", () => {
  expect(rodadasDoJogo(0)).toBe("Nenhuma rodada");
  expect(rodadasDoJogo(1)).toBe("1 rodada");
  expect(rodadasDoJogo(12)).toBe("12 rodadas");
});

test("juntarNomes com um, dois e três", () => {
  expect(juntarNomes([])).toBe("");
  expect(juntarNomes(["Ana"])).toBe("Ana");
  expect(juntarNomes(["Ana", "Pedro"])).toBe("Ana e Pedro");
  expect(juntarNomes(["Ana", "Pedro", "Bia"])).toBe("Ana, Pedro e Bia");
});
