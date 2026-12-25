import assert from "node:assert/strict";
import { test } from "node:test";
import { CENARIOS } from "./cenarios.ts";
import {
  camadaDoArquivo,
  cenariosDoTeste,
  cenariosDoTitulo,
  conferir,
  segmentosDoVitest,
} from "./titulos.ts";

test("um CEN com ponto", () => {
  assert.deepEqual(cenariosDoTitulo("CEN-46 · empate"), ["CEN-46"]);
});

test("números soltos depois de CEN", () => {
  assert.deepEqual(cenariosDoTitulo("CEN-46, 47 · x"), ["CEN-46", "CEN-47"]);
  assert.deepEqual(cenariosDoTitulo("CEN-18, 19, 64, 65 · x"), [
    "CEN-18",
    "CEN-19",
    "CEN-64",
    "CEN-65",
  ]);
});

test("vários CEN separados por ponto", () => {
  assert.deepEqual(cenariosDoTitulo("CEN-46 · CEN-47 · x"), ["CEN-46", "CEN-47"]);
  assert.deepEqual(cenariosDoTitulo("CEN-09 · CEN-10 · CEN-11 · x"), [
    "CEN-09",
    "CEN-10",
    "CEN-11",
  ]);
});

test("CEN unidos por e", () => {
  assert.deepEqual(cenariosDoTitulo("CEN-46 e CEN-47 · x"), ["CEN-46", "CEN-47"]);
});

test("para no primeiro texto", () => {
  assert.deepEqual(cenariosDoTitulo("CEN-20, 24 · JOGAR com 2 escalados"), ["CEN-20", "CEN-24"]);
  // um número que abre uma frase não é um CEN solto
  assert.deepEqual(cenariosDoTitulo("CEN-46 · 10 segundos depois"), ["CEN-46"]);
});

test("título sem CEN", () => {
  assert.deepEqual(cenariosDoTitulo("abre o app"), []);
  assert.deepEqual(cenariosDoTitulo("D-58 · ocultar"), []);
});

test("CEN fora de 01..66 é erro", () => {
  for (const segmento of ["CEN-67 · x", "CEN-00 · x", "CEN-46, 67 · x"]) {
    assert.throws(
      () => cenariosDoTitulo(segmento),
      (erro: unknown) => erro instanceof Error && erro.message.includes(segmento),
    );
  }
});

test("o describe vale para o teste de dentro", () => {
  assert.deepEqual(cenariosDoTeste(["CEN-55 · apagar", "a linha some"]), ["CEN-55"]);
  assert.deepEqual(cenariosDoTeste(["CEN-55 · apagar", "CEN-55 · a linha some"]), ["CEN-55"]);
});

test("nome do Vitest separado por >", () => {
  assert.deepEqual(segmentosDoVitest("CEN-55 · lista > apagar some"), [
    "CEN-55 · lista",
    "apagar some",
  ]);
});

test("conferir aponta o que falta por camada", () => {
  const { faltam } = conferir([{ segmentos: ["CEN-46 · empate"], camada: "E" }]);
  assert.ok(faltam.some((f) => f.id === "CEN-46" && f.camada === "U"));
  assert.ok(!faltam.some((f) => f.id === "CEN-46" && f.camada === "E"));
  // tipo U não cobra E, tipo E não cobra U
  assert.ok(!faltam.some((f) => f.id === "CEN-05" && f.camada === "E"));
  assert.ok(!faltam.some((f) => f.id === "CEN-01" && f.camada === "U"));
});

test("a lista tem os 66 em ordem de id única", () => {
  assert.equal(CENARIOS.length, 66);
  assert.equal(new Set(CENARIOS.map((c) => c.id)).size, 66);
  for (const { id } of CENARIOS) assert.match(id, /^CEN-(0[1-9]|[1-5]\d|6[0-6])$/);
});

test("spec da vitrine não conta como E", () => {
  assert.equal(camadaDoArquivo("e2e", "botao.spec.ts"), null);
  assert.equal(camadaDoArquivo("e2e", "jogador/rodada.spec.ts"), "E");
  assert.equal(camadaDoArquivo("e2e", "jogador/botao.spec.ts"), "E");
  assert.equal(camadaDoArquivo("completo", "festa-real.spec.ts"), "E");
});
