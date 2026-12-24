import { expect, test } from "vitest";
import {
  chaveNome,
  contarGrafemas,
  LIMITE_BRUTO_NOME,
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

test("nome tem teto na entrada crua, mesmo com um grafema só", () => {
  expect(LIMITE_BRUTO_NOME).toBe(400);
  expect(normalizarNome(`a${"\u200D".repeat(10000)}`)).toBeNull();
  expect(normalizarNome("a".repeat(401), LIMITE_NOME_JOGO)).toBeNull();
  expect(normalizarNome(`Ana${" ".repeat(397)}`)).toBe("Ana"); // 400 unidades: no teto
  expect(normalizarNome(`Ana${" ".repeat(398)}`)).toBeNull();
});

test("CEN-13 · nome só com caracteres invisíveis", () => {
  for (const invisivel of ["\u200B", "\u200D", "\u3164", "\u202E", "\uFE0F", " \u200B "]) {
    expect(normalizarNome(invisivel)).toBeNull();
  }
});

test("CEN-12 · caractere invisível não cria um nome diferente", () => {
  expect(normalizarNome("Ana\u200B")).toBe("Ana");
  expect(normalizarNome("\u202EAna")).toBe("Ana");
  expect(chaveNome("Ana\u200B")).toBe(chaveNome("Ana"));
  expect(chaveNome("An\u200Da")).toBe(chaveNome("Ana"));
  expect(chaveNome("\uFF21\uFF4E\uFF41")).toBe(chaveNome("Ana")); // largura total
});

test("CEN-12 · invisível entre a letra e o acento não muda o nome", () => {
  expect(normalizarNome("Vo\u200B\u0301")).toBe("Vó");
  expect(chaveNome("Vo\u200B\u0301")).toBe(chaveNome("Vó"));
});

test("tab e quebra de linha viram um espaço só", () => {
  expect(normalizarNome("Ana\nMaria")).toBe("Ana Maria");
  expect(normalizarNome("Ana\tMaria")).toBe("Ana Maria");
  expect(normalizarNome("a \u0000 b")).toBe("a b");
});

test("nome e chave saem na forma composta", () => {
  expect(normalizarNome("Vo\u0301")).toBe("Vó");
  expect(chaveNome("Vo\u0301")).toBe(chaveNome("Vó"));
});

test("emoji composto continua inteiro", () => {
  const bandeira = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}";
  expect(normalizarNome(bandeira)).toBe(bandeira);
  expect(contarGrafemas(bandeira)).toBe(1);
  expect(normalizarNome("\u2764\uFE0F")).toBe("\u2764\uFE0F");
});
