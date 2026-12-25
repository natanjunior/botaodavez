import { expect, test } from "vitest";
import { criarLog, descreverErro } from "./log.ts";

test("log omite segredos em qualquer profundidade", () => {
  const linhas: string[] = [];
  const log = criarLog((linha) => linhas.push(linha));
  log.info("teste", { ola: { token: "segredo-1" }, jwt: "segredo-2" });
  expect(linhas[0]).not.toContain("segredo-1");
  expect(linhas[0]).not.toContain("segredo-2");
  expect(linhas[0]).toContain("[omitido]");
});

test("log escreve uma linha JSON com nivel e msg", () => {
  const linhas: string[] = [];
  const log = criarLog((linha) => linhas.push(linha));
  log.info("a");
  log.aviso("b");
  log.erro("c", { texto: "duas\nlinhas" });
  expect(linhas.every((linha) => !linha.includes("\n"))).toBe(true);
  expect(linhas.map((linha) => JSON.parse(linha))).toEqual([
    { nivel: "info", msg: "a" },
    { nivel: "aviso", msg: "b" },
    { nivel: "erro", msg: "c", dados: { texto: "duas\nlinhas" } },
  ]);
});

test("log omite segredos sem olhar maiúsculas, também dentro de listas", () => {
  const linhas: string[] = [];
  const log = criarLog((linha) => linhas.push(linha));
  const segredos = {
    Authorization: "s-1",
    Token: "s-2",
    JWT: "s-3",
    segredo: "s-4",
    Identidade: "s-5",
    SENHA: "s-6",
    segredoTelao: "s-7",
    SegredoTelao: "s-8",
  };
  log.erro("x", { lista: [{ ...segredos }, [{ token: "s-9" }]], ...segredos, codigo: "K7M4Q" });
  for (let i = 1; i <= 9; i += 1) expect(linhas[0]).not.toContain(`s-${i}`);
  const lido = JSON.parse(linhas[0] ?? "");
  expect(lido.dados.codigo).toBe("K7M4Q");
  expect(lido.dados.JWT).toBe("[omitido]");
  expect(lido.dados.lista[1][0].token).toBe("[omitido]");
});

test("log que não serializa escreve uma linha só com o nível e a msg", () => {
  const linhas: string[] = [];
  const log = criarLog((linha) => linhas.push(linha));
  const circular: Record<string, unknown> = {};
  circular.eu = circular;
  log.erro("circular", { circular });
  log.aviso("grande", { n: 10n });
  expect(linhas.map((linha) => JSON.parse(linha))).toEqual([
    { nivel: "erro", msg: "circular", dados: "[não serializável]" },
    { nivel: "aviso", msg: "grande", dados: "[não serializável]" },
  ]);
});

test("descreverErro nunca lança", () => {
  expect(descreverErro(new Error("x"))).toBe("Error: x");
  expect(descreverErro(Object.create(null))).toBe("[erro sem descrição]");
  const hostil = {
    toString() {
      throw new Error("toString hostil");
    },
  };
  expect(descreverErro(hostil)).toBe("[erro sem descrição]");
});
