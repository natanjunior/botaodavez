import * as v from "valibot";
import { expect, test } from "vitest";
import { criarJogo } from "./jogo.ts";
import { projetar } from "./projecao.ts";
import {
  esquemaEnvelopeServidor,
  esquemaOla,
  FECHAMENTO,
  NAO_RECONECTA,
  TIPOS_RETRATO,
  TOKEN_VALIDO,
} from "./protocolo.ts";
import { base } from "./teste/util.ts";

const TOKEN = "Ab0_-".padEnd(22, "x");

function aceitaOla(entrada: unknown): boolean {
  return v.safeParse(esquemaOla, entrada).success;
}

function aceitaEnvelope(entrada: unknown): boolean {
  return v.safeParse(esquemaEnvelopeServidor, entrada).success;
}

test("ola aceita os três papéis", () => {
  expect(aceitaOla({ tipo: "ola", papel: "jogador", token: TOKEN })).toBe(true);
  expect(aceitaOla({ tipo: "ola", papel: "jogador", token: TOKEN, jwt: "a.b.c" })).toBe(true);
  expect(aceitaOla({ tipo: "ola", papel: "organizador", jwt: "a.b.c" })).toBe(true);
  expect(aceitaOla({ tipo: "ola", papel: "telao", segredo: TOKEN })).toBe(true);
});

test("ola recusa token fora do formato", () => {
  const ruins = ["x".repeat(21), "x".repeat(23), `+${"x".repeat(21)}`, `/${"x".repeat(21)}`];
  for (const ruim of ruins) {
    expect(TOKEN_VALIDO.test(ruim), ruim).toBe(false);
    expect(aceitaOla({ tipo: "ola", papel: "jogador", token: ruim }), ruim).toBe(false);
    expect(aceitaOla({ tipo: "ola", papel: "telao", segredo: ruim }), ruim).toBe(false);
  }
});

test("ola recusa campo a mais", () => {
  const extra = { participacaoId: "ana" };
  expect(aceitaOla({ tipo: "ola", papel: "jogador", token: TOKEN, ...extra })).toBe(false);
  expect(aceitaOla({ tipo: "ola", papel: "organizador", jwt: "a", ...extra })).toBe(false);
  expect(aceitaOla({ tipo: "ola", papel: "telao", segredo: TOKEN, ...extra })).toBe(false);
});

test("ola recusa jwt acima de 4096 caracteres", () => {
  const limite = "j".repeat(4096);
  expect(aceitaOla({ tipo: "ola", papel: "organizador", jwt: limite })).toBe(true);
  expect(aceitaOla({ tipo: "ola", papel: "organizador", jwt: `${limite}j` })).toBe(false);
  expect(aceitaOla({ tipo: "ola", papel: "jogador", token: TOKEN, jwt: `${limite}j` })).toBe(false);
});

test("envelope de retrato aceita um Retrato do projetar", () => {
  const retrato = projetar(criarJogo(base), { tipo: "telao" });
  const envelope = { tipo: "retrato", carga: "c1", versao: 3, gravacao: null, retrato };

  expect(v.parse(esquemaEnvelopeServidor, envelope)).toEqual(envelope);
  expect(aceitaEnvelope({ ...envelope, gravacao: "atrasada" })).toBe(true);
  expect(aceitaEnvelope({ ...envelope, retrato: { tipo: "outro" } })).toBe(false);
});

test("envelope aceita recusa, erro e batida", () => {
  expect(aceitaEnvelope({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } })).toBe(true);
  expect(
    aceitaEnvelope({ tipo: "recusa", recusa: { codigo: "escaladoIndisponivel", ids: ["ana"] } }),
  ).toBe(true);
  expect(aceitaEnvelope({ tipo: "erro", erro: "limite", esperarMs: 500 })).toBe(true);
  expect(aceitaEnvelope({ tipo: "erro", erro: "naoAutenticado" })).toBe(true);
  expect(aceitaEnvelope({ tipo: "erro", erro: "interno" })).toBe(true);
  expect(aceitaEnvelope({ tipo: "batida" })).toBe(true);
});

test("envelope recusa tipo desconhecido", () => {
  expect(aceitaEnvelope({ tipo: "outro" })).toBe(false);
  expect(aceitaEnvelope({ tipo: "erro", erro: "outro" })).toBe(false);
});

test("envelope aceita campo a mais em retrato, recusa, erro e batida", () => {
  const retrato = { tipo: "naoExiste" };
  const mensagens = [
    { tipo: "retrato", carga: "c1", versao: 3, gravacao: null, retrato },
    { tipo: "recusa", recusa: { codigo: "nomeEmUso" } },
    { tipo: "erro", erro: "interno" },
    { tipo: "batida" },
  ];
  for (const mensagem of mensagens)
    expect(aceitaEnvelope({ ...mensagem, ultimo: "x" }), mensagem.tipo).toBe(true);
});

test("envelope continua recusando tipo de retrato desconhecido", () => {
  const envelope = { tipo: "retrato", carga: "c1", versao: 3, gravacao: null };
  expect(aceitaEnvelope({ ...envelope, retrato: { tipo: "placarNovo" } })).toBe(false);
});

test("TIPOS_RETRATO tem os sete tipos", () => {
  expect(TIPOS_RETRATO).toEqual([
    "naoExiste",
    "entrar",
    "aguardando",
    "recusado",
    "fora",
    "jogo",
    "fim",
  ]);
});

test("FECHAMENTO tem os códigos da aplicação e o interno 1011", () => {
  expect(FECHAMENTO).toEqual({
    naoExiste: 4404,
    apagado: 4410,
    semOla: 4400,
    limite: 4429,
    bancoIndisponivel: 4503,
    naoAutenticado: 4401,
    interno: 1011,
    reiniciando: 1012,
    olaAtrasado: 4408,
  });
});

test("NAO_RECONECTA tem naoExiste, apagado e semOla", () => {
  expect(NAO_RECONECTA).toEqual([FECHAMENTO.naoExiste, FECHAMENTO.apagado, FECHAMENTO.semOla]);
  expect(NAO_RECONECTA).toEqual([4404, 4410, 4400]);
});

test("1012 e 4408 não estão em NAO_RECONECTA; 4400, 4404 e 4410 estão", () => {
  expect(NAO_RECONECTA).not.toContain(1012);
  expect(NAO_RECONECTA).not.toContain(4408);
  for (const codigo of [4400, 4404, 4410]) expect(NAO_RECONECTA).toContain(codigo);
});
