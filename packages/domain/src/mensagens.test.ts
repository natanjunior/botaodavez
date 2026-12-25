import * as v from "valibot";
import { expect, test } from "vitest";
import { esquemaMensagemCliente } from "./mensagens.ts";

function valida(mensagem: unknown): boolean {
  return v.safeParse(esquemaMensagemCliente, mensagem).success;
}

const avatar = { estilo: "fun-emoji", semente: "Ana" };

function comTempo(ms: number): unknown {
  return { tipo: "responder", rodadaId: "r1", resposta: { tipo: "tempo", ms } };
}

test("mensagem com ms negativo ou acima do limite é inválida", () => {
  expect(valida(comTempo(-1))).toBe(false);
  expect(valida(comTempo(10001))).toBe(false);
  expect(valida(comTempo(312.5))).toBe(false);
  expect(valida(comTempo(312))).toBe(true);
  expect(valida(comTempo(0))).toBe(true);
  expect(valida(comTempo(10000))).toBe(true);
  expect(valida({ tipo: "responder", rodadaId: "r1", resposta: { tipo: "queimou" } })).toBe(true);
  expect(valida({ tipo: "responder", rodadaId: "r1", resposta: { tipo: "naoApertou" } })).toBe(
    true,
  );
  expect(valida({ tipo: "responder", rodadaId: "r1", resposta: { tipo: "queimou", ms: 1 } })).toBe(
    false,
  );
  expect(valida({ tipo: "responder", rodadaId: "r1", resposta: { tipo: "oculto" } })).toBe(false);
});

test("nome com 500 caracteres é inválido no schema", () => {
  expect(valida({ tipo: "pedirEntrada", nome: "a".repeat(500), avatar })).toBe(false);
  expect(valida({ tipo: "renomear", nome: "a".repeat(401), avatar })).toBe(false);
  expect(valida({ tipo: "renomearJogo", nome: "a".repeat(500) })).toBe(false);
  const familias = "👨‍👩‍👧‍👦".repeat(20);
  expect(familias.length).toBe(220);
  expect(valida({ tipo: "pedirEntrada", nome: familias, avatar })).toBe(true);
  expect(valida({ tipo: "renomear", nome: familias, avatar })).toBe(true);
  expect(valida({ tipo: "renomearJogo", nome: "a".repeat(400) })).toBe(true);
});

test("pedirEntrada vinda do cliente não aceita organizador:true", () => {
  expect(valida({ tipo: "pedirEntrada", nome: "Ana", avatar })).toBe(true);
  expect(valida({ tipo: "pedirEntrada", nome: "Ana", avatar, organizador: true })).toBe(false);
  expect(valida({ tipo: "pedirEntrada", nome: "Ana", avatar, identidade: "x" })).toBe(false);
  expect(valida({ tipo: "pedirEntrada", nome: "Ana", avatar, participacaoId: "p1" })).toBe(false);
  expect(valida({ tipo: "pedirEntrada", nome: "Ana", avatar: { ...avatar, cor: "x" } })).toBe(
    false,
  );
  expect(valida({ tipo: "pedirEntrada", nome: "Ana" })).toBe(false);
});

test("jogar vindo do cliente não traz sorteio", () => {
  expect(valida({ tipo: "jogar" })).toBe(true);
  expect(valida({ tipo: "jogar", sorteio: 0.5 })).toBe(false);
  expect(valida({ tipo: "jogar", rodadaId: "r1" })).toBe(false);
  expect(valida({ tipo: "desempatar" })).toBe(true);
  expect(valida({ tipo: "desempatar", sorteio: 0.5 })).toBe(false);
});

test("tipo desconhecido é inválido", () => {
  for (const tipo of ["ping", "oculto", "conectou", "desconectou", "tique", "apagar"])
    expect(valida({ tipo })).toBe(false);
  expect(valida({})).toBe(false);
  expect(valida(null)).toBe(false);
  expect(valida("sair")).toBe(false);
});

test("as mensagens da mesa e do jogador", () => {
  const validas: unknown[] = [
    { tipo: "sair" },
    { tipo: "renomear", nome: "Aninha", avatar },
    { tipo: "aceitar", participacaoId: "p1" },
    { tipo: "recusar", participacaoId: "p1" },
    { tipo: "tirarDoJogo", participacaoId: "p1" },
    { tipo: "fecharSem", participacaoId: "p1" },
    { tipo: "escalar", participacaoIds: [] },
    { tipo: "escalar", participacaoIds: Array.from({ length: 50 }, (_, i) => `p${i}`) },
    { tipo: "parar" },
    { tipo: "dividirEmpate" },
    { tipo: "encerrar" },
    { tipo: "renomearJogo", nome: "Natal 2026" },
  ];
  for (const m of validas) expect(valida(m)).toBe(true);
  const invalidas: unknown[] = [
    { tipo: "sair", participacaoId: "p1" },
    { tipo: "aceitar" },
    { tipo: "aceitar", participacaoId: "p".repeat(65) },
    { tipo: "aceitar", participacaoId: 1 },
    { tipo: "escalar", participacaoIds: Array.from({ length: 51 }, (_, i) => `p${i}`) },
    { tipo: "escalar", participacaoIds: ["p".repeat(65)] },
    { tipo: "responder", rodadaId: "r".repeat(65), resposta: { tipo: "queimou" } },
    { tipo: "encerrar", agora: 1 },
    { tipo: "renomear", nome: "Ana", avatar: { estilo: "e".repeat(41), semente: "x" } },
    { tipo: "renomear", nome: "Ana", avatar: { estilo: "x", semente: "s".repeat(101) } },
  ];
  for (const m of invalidas) expect(valida(m)).toBe(false);
  expect(valida({ tipo: "aceitar", participacaoId: "p".repeat(64) })).toBe(true);
  expect(
    valida({
      tipo: "renomear",
      nome: "Ana",
      avatar: { estilo: "e".repeat(40), semente: "s".repeat(100) },
    }),
  ).toBe(true);
});

test("avatar com caractere de controle ou surrogate solto é inválido", () => {
  const ruins = ["\u0000", "a\u0000b", "\u001f", "\u007f", "\uD800", "x\uDC00"];
  for (const tipo of ["pedirEntrada", "renomear"])
    for (const ruim of ruins) {
      expect(valida({ tipo, nome: "Ana", avatar: { estilo: ruim, semente: "Ana" } })).toBe(false);
      expect(valida({ tipo, nome: "Ana", avatar: { estilo: "fun-emoji", semente: ruim } })).toBe(
        false,
      );
    }
  // emoji (par de surrogates), acentos e espaço continuam valendo
  for (const tipo of ["pedirEntrada", "renomear"])
    expect(
      valida({ tipo, nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Vó 👵🏽 ã" } }),
    ).toBe(true);
});
