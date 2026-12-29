import { expect, test } from "vitest";
import * as textos from "./textos.ts";
import { entreEm, jaApertaram, naDisputa, qrPara, rodadaValendo } from "./textos.ts";

test("entreEm e qrPara recebem o endereço sem http", () => {
  expect(entreEm("botaodavez.app/KHEAM")).toBe("Entre em botaodavez.app/KHEAM");
  expect(qrPara("botaodavez.app/KHEAM")).toBe("QR code para entrar em botaodavez.app/KHEAM");
});

test("naDisputa, jaApertaram e rodadaValendo", () => {
  expect(naDisputa(8)).toBe("8 NA DISPUTA");
  expect(jaApertaram(3, 8)).toBe("JÁ APERTARAM 3/8");
  expect(rodadaValendo(3)).toBe("RODADA 3 · VALENDO!");
});

test("nenhum texto do telão tem CAMPEÃ, CAMPEÃO nem CAMPEÕES", () => {
  const todos = Object.values(textos).map((t) =>
    typeof t === "function" ? (t as (...a: unknown[]) => string)(2, 3) : t,
  );
  for (const t of todos) expect(String(t)).not.toMatch(/CAMPE(Ã|ÃO|ÕES)/i);
});
