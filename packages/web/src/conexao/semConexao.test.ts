import { expect, test } from "vitest";
import { motivoSemConexao } from "./semConexao.ts";

const BASE = {
  temRetrato: false,
  precisaAtualizar: false,
  fechada: false,
  online: true,
  passouPrazo: false,
  ultimoFechamento: null,
} as const;

test("com retrato nunca é T11", () => {
  expect(motivoSemConexao({ ...BASE, temRetrato: true, online: false })).toBeNull();
  expect(motivoSemConexao({ ...BASE, temRetrato: true, passouPrazo: true })).toBeNull();
  expect(motivoSemConexao({ ...BASE, temRetrato: true, ultimoFechamento: 4429 })).toBeNull();
});

test("offline sem retrato é rede na hora", () => {
  expect(motivoSemConexao({ ...BASE, online: false })).toBe("rede");
  expect(motivoSemConexao({ ...BASE, online: false, ultimoFechamento: 1006 })).toBe("rede");
});

test("10 s sem retrato é rede", () => {
  expect(motivoSemConexao(BASE)).toBeNull();
  expect(motivoSemConexao({ ...BASE, passouPrazo: true })).toBe("rede");
  expect(motivoSemConexao({ ...BASE, passouPrazo: true, ultimoFechamento: 4401 })).toBe("rede");
});

test("4429 sem retrato é limite na hora", () => {
  expect(motivoSemConexao({ ...BASE, ultimoFechamento: 4429 })).toBe("limite");
  expect(motivoSemConexao({ ...BASE, ultimoFechamento: 4429, online: false })).toBe("limite");
});

test("retrato de tipo desconhecido nunca vira T11", () => {
  const atualizar = { ...BASE, precisaAtualizar: true };
  expect(motivoSemConexao({ ...atualizar, online: false, passouPrazo: true })).toBeNull();
  expect(motivoSemConexao({ ...atualizar, ultimoFechamento: 4429 })).toBeNull();
});

test("4404, 4410 e 4400 sem retrato nunca viram T11, nem aos 10 s", () => {
  for (const ultimoFechamento of [4404, 4410, 4400]) {
    expect(motivoSemConexao({ ...BASE, ultimoFechamento })).toBeNull();
    expect(motivoSemConexao({ ...BASE, ultimoFechamento, passouPrazo: true })).toBeNull();
    expect(motivoSemConexao({ ...BASE, ultimoFechamento, online: false })).toBeNull();
    expect(
      motivoSemConexao({ ...BASE, ultimoFechamento, fechada: true, online: false }),
    ).toBeNull();
  }
});

test("conexão fechada nunca é T11", () => {
  expect(motivoSemConexao({ ...BASE, fechada: true, online: false, passouPrazo: true })).toBeNull();
  expect(motivoSemConexao({ ...BASE, fechada: true, ultimoFechamento: 4429 })).toBeNull();
});
