import { expect, test } from "vitest";
import { decidirToque, decidirVolta, restanteDoAmarelo } from "./medicao.ts";

const LIMITE = 10000;

test("toque no amarelo queima", () => {
  expect(
    decidirToque({ fase: "amarelo", inicioVerde: null, instante: 100, limiteVerdeMs: LIMITE }),
  ).toEqual({
    tipo: "queimou",
  });
});

test("toque na espera ou no fim é ignorado", () => {
  expect(
    decidirToque({ fase: "espera", inicioVerde: null, instante: 100, limiteVerdeMs: LIMITE }),
  ).toBeNull();
  expect(
    decidirToque({ fase: "fim", inicioVerde: 50, instante: 100, limiteVerdeMs: LIMITE }),
  ).toBeNull();
});

test("D-60 · toque antes do quadro verde queima, mesmo com a fase já verde", () => {
  const r = decidirToque({
    fase: "verde",
    inicioVerde: 1000,
    instante: 999,
    limiteVerdeMs: LIMITE,
  });
  expect(r).toEqual({ tipo: "queimou" });
  expect(r).not.toEqual({ tipo: "tempo", ms: 0 });
});

test("inicioVerde indefinido queima", () => {
  expect(
    decidirToque({ fase: "verde", inicioVerde: null, instante: 1000, limiteVerdeMs: LIMITE }),
  ).toEqual({
    tipo: "queimou",
  });
});

test("toque depois do limite é não apertou", () => {
  expect(
    decidirToque({
      fase: "verde",
      inicioVerde: 1000,
      instante: 1000 + 10001,
      limiteVerdeMs: LIMITE,
    }),
  ).toEqual({
    tipo: "naoApertou",
  });
});

test("CEN-28 · tempo é o toque menos o quadro, arredondado", () => {
  expect(
    decidirToque({ fase: "verde", inicioVerde: 1000, instante: 1312.4, limiteVerdeMs: LIMITE }),
  ).toEqual({
    tipo: "tempo",
    ms: 312,
  });
  expect(
    decidirToque({
      fase: "verde",
      inicioVerde: 1000,
      instante: 1000 + 10000,
      limiteVerdeMs: LIMITE,
    }),
  ).toEqual({
    tipo: "tempo",
    ms: 10000,
  });
  expect(
    decidirToque({ fase: "verde", inicioVerde: 1000, instante: 1000, limiteVerdeMs: LIMITE }),
  ).toEqual({
    tipo: "tempo",
    ms: 0,
  });
});

test("restanteDoAmarelo desconta o tempo desde a chegada e não fica negativo", () => {
  expect(restanteDoAmarelo({ duracaoAmareloMs: 1500, chegada: 1000, agora: 1400 })).toBe(1100);
  expect(restanteDoAmarelo({ duracaoAmareloMs: 1500, chegada: 1000, agora: 1000 })).toBe(1500);
  expect(restanteDoAmarelo({ duracaoAmareloMs: 1500, chegada: 1000, agora: 5000 })).toBe(0);
});

test("D-58 · volta dentro do amarelo continua; depois, ou oculta no verde, não apertou", () => {
  const base = { chegada: 1000, duracaoAmareloMs: 1500 };
  expect(decidirVolta({ ...base, fase: "amarelo", ocultaNoVerde: false, agora: 2499 })).toBe(
    "continua",
  );
  expect(decidirVolta({ ...base, fase: "amarelo", ocultaNoVerde: false, agora: 2500 })).toBe(
    "naoApertou",
  );
  expect(decidirVolta({ ...base, fase: "verde", ocultaNoVerde: true, agora: 1200 })).toBe(
    "naoApertou",
  );
  expect(decidirVolta({ ...base, fase: "espera", ocultaNoVerde: false, agora: 1200 })).toBeNull();
  expect(decidirVolta({ ...base, fase: "fim", ocultaNoVerde: true, agora: 9000 })).toBeNull();
});
