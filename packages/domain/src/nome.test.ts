import { expect, test } from "vitest";
import {
  chaveNome,
  LIMITE_NOME_JOGADOR,
  LIMITE_NOME_JOGO,
  nomePadraoJogo,
  normalizarNome,
} from "./nome.ts";

test("CEN-02 · jogo nasce com o nome do dia", () => {
  // 24/12 às 23:30 em Brasília já é 25/12 em UTC.
  expect(nomePadraoJogo(Date.UTC(2026, 11, 25, 2, 30))).toBe("Jogo de 24/12");
});

test("CEN-13 · nome vazio", () => {
  expect(normalizarNome("")).toBeNull();
  expect(normalizarNome("   ")).toBeNull();
});

test("nome normaliza espaços e conta grafemas", () => {
  expect(LIMITE_NOME_JOGADOR).toBe(20);
  expect(LIMITE_NOME_JOGO).toBe(40);
  expect(normalizarNome("  Vó   Maria ")).toBe("Vó Maria");
  const familia = "👨‍👩‍👧"; // 5 code points, 1 grafema: prova que não conta code points
  expect(normalizarNome(familia.repeat(20))).toBe(familia.repeat(20));
  expect(normalizarNome(familia.repeat(21))).toBeNull();
  expect(normalizarNome("a".repeat(21))).toBeNull();
  expect(normalizarNome("a".repeat(40), LIMITE_NOME_JOGO)).toBe("a".repeat(40));
});

test("nome sem caractere de controle e na mesma forma Unicode", () => {
  expect(normalizarNome("Ana\u0000")).toBe("Ana");
  expect(chaveNome(normalizarNome("Vo\u0301") ?? "")).toBe(chaveNome("Vó"));
});

test("CEN-12 · chaveNome ignora maiúsculas e espaço", () => {
  expect(chaveNome(normalizarNome("ANA ") ?? "")).toBe(chaveNome("ana"));
});
