import { expect, test } from "vitest";
import { guardarMudo, lerMudo } from "./mudo.ts";
import { apagarPerfil, guardarPerfil, lerPerfil, type Perfil } from "./perfil.ts";

const ANA: Perfil = { nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Ana" } };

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

test("perfil guardado volta igual", () => {
  const armazenamento = armazenamentoFalso();
  expect(lerPerfil(armazenamento)).toBeNull();
  guardarPerfil(ANA, armazenamento);
  expect(armazenamento.getItem("bdv:perfil")).not.toBeNull();
  expect(lerPerfil(armazenamento)).toEqual(ANA);
});

test.each([
  "{",
  "null",
  '"Ana"',
  '{"nome":"Ana"}',
  '{"nome":"Ana","avatar":null}',
  '{"nome":"Ana","avatar":{"estilo":"fun-emoji"}}',
  '{"nome":1,"avatar":{}}',
  '{"nome":1,"avatar":{"estilo":"fun-emoji","semente":"Ana"}}',
])("perfil corrompido ou sem avatar vira null: %s", (guardado) => {
  const armazenamento = armazenamentoFalso();
  armazenamento.setItem("bdv:perfil", guardado);
  expect(lerPerfil(armazenamento)).toBeNull();
});

test("apagarPerfil some com ele", () => {
  const armazenamento = armazenamentoFalso();
  guardarPerfil(ANA, armazenamento);
  apagarPerfil(armazenamento);
  expect(armazenamento.getItem("bdv:perfil")).toBeNull();
  expect(lerPerfil(armazenamento)).toBeNull();
});

test("mudo começa desligado e é lembrado", () => {
  const armazenamento = armazenamentoFalso();
  expect(lerMudo(armazenamento)).toBe(false);
  guardarMudo(true, armazenamento);
  expect(armazenamento.getItem("bdv:mudo")).toBe("1");
  expect(lerMudo(armazenamento)).toBe(true);
  guardarMudo(false, armazenamento);
  expect(armazenamento.getItem("bdv:mudo")).toBe("0");
  expect(lerMudo(armazenamento)).toBe(false);
});
