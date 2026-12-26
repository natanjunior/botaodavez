import { TOKEN_VALIDO } from "@bdv/domain";
import { expect, test, vi } from "vitest";
import { __trocarArmazenamento } from "../aparelho/armazenamento.ts";
import { lerToken, trocarToken } from "./token.ts";

function armazenamentoFalso(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() {
      return dados.size;
    },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (i) => [...dados.keys()][i] ?? null,
    removeItem: (chave) => {
      dados.delete(chave);
    },
    setItem: (chave, valor) => {
      dados.set(chave, valor);
    },
  };
}

test("gera token de 22 caracteres e reaproveita", () => {
  const armazenamento = armazenamentoFalso();
  const token = lerToken(armazenamento);
  expect(token).toHaveLength(22);
  expect(token).toMatch(TOKEN_VALIDO);
  expect(armazenamento.getItem("bdv:token")).toBe(token);
  expect(lerToken(armazenamento)).toBe(token);
});

test("trocarToken gera outro", () => {
  const armazenamento = armazenamentoFalso();
  const antigo = lerToken(armazenamento);
  const novo = trocarToken(armazenamento);
  expect(novo).toMatch(TOKEN_VALIDO);
  expect(novo).not.toBe(antigo);
  expect(lerToken(armazenamento)).toBe(novo);
});

test("token guardado fora do formato é trocado", () => {
  const armazenamento = armazenamentoFalso();
  armazenamento.setItem("bdv:token", "curto");
  const token = lerToken(armazenamento);
  expect(token).toMatch(TOKEN_VALIDO);
  expect(armazenamento.getItem("bdv:token")).toBe(token);
});

test("lerToken com localStorage lançando gera um token válido e o mesmo na segunda chamada", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("x", "SecurityError");
  });
  __trocarArmazenamento(null);
  try {
    const token = lerToken();
    expect(token).toMatch(TOKEN_VALIDO);
    expect(lerToken()).toBe(token);
  } finally {
    vi.restoreAllMocks();
    __trocarArmazenamento(null);
  }
});
