import { expect, test } from "vitest";
import { ALFABETO_CODIGO, gerarCodigo, normalizarCodigo, TAMANHO_CODIGO } from "./codigo.ts";
import { sequencia } from "./teste/util.ts";

test("CEN-02 · código tem 5 caracteres sem ambíguos", () => {
  expect(TAMANHO_CODIGO).toBe(5);
  expect(ALFABETO_CODIGO).toHaveLength(31);
  expect(ALFABETO_CODIGO).not.toMatch(/[0O1IL]/);
  expect(gerarCodigo(sequencia([0, 0.2, 0.5, 0.8, 0.999]))).toBe("28HTZ");
});

test("CEN-08 · código digitado em minúsculas ou com espaço", () => {
  expect(normalizarCodigo(" k7m4q ")).toBe("K7M4Q");
  expect(normalizarCodigo("K7M4")).toBeNull();
  expect(normalizarCodigo("K7M4O")).toBeNull(); // O não existe no alfabeto
});

test("aleatório fora de [0,1) é erro do servidor", () => {
  expect(() => gerarCodigo(sequencia([0, 0, 0, 0, 1]))).toThrow(Error);
  expect(() => gerarCodigo(sequencia([-0.5]))).toThrow(Error);
});
