import { expect, test } from "vitest";
import { criarLog } from "./log.ts";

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
