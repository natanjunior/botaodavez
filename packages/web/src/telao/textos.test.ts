import { expect, test } from "vitest";
import * as textos from "./textos.ts";
import { entreEm, qrPara } from "./textos.ts";

test("entreEm e qrPara recebem o endereço sem http", () => {
  expect(entreEm("botaodavez.app/KHEAM")).toBe("Entre em botaodavez.app/KHEAM");
  expect(qrPara("botaodavez.app/KHEAM")).toBe("QR code para entrar em botaodavez.app/KHEAM");
});

test("textos iguais aos da main: nenhum dos novos da R1", () => {
  expect(textos.VALENDO).toBe("VALENDO!");
  const nomes = Object.keys(textos);
  for (const nome of [
    "rodadaValendo",
    "naDisputa",
    "jaApertaram",
    "FIM_MAIS_VITORIAS",
    "APONTE_A_CAMERA",
    "TELAO_SEM_SOM",
    "LIGAR_SOM",
  ])
    expect(nomes).not.toContain(nome);
});

test("nenhum texto do telão tem CAMPEÃ, CAMPEÃO nem CAMPEÕES", () => {
  const todos = Object.values(textos).map((t) =>
    typeof t === "function" ? (t as (...a: unknown[]) => string)(2, 3) : t,
  );
  for (const t of todos) expect(String(t)).not.toMatch(/CAMPE(Ã|ÃO|ÕES)/i);
});
