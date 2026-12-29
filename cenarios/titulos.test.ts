import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { CENARIOS } from "./cenarios.ts";
import {
  ARQUIVOS_DA_VITRINE,
  camadaDoArquivo,
  cenariosDoTeste,
  cenariosDoTitulo,
  conferir,
  MAIOR_CEN,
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

test("CEN fora de 01 ao maior id é erro", () => {
  const fora = MAIOR_CEN + 1;
  for (const segmento of [`CEN-${fora} · x`, "CEN-00 · x", `CEN-46, ${fora} · x`]) {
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

test("a lista tem os 69 em ordem de id única", () => {
  assert.equal(CENARIOS.length, 69);
  assert.equal(new Set(CENARIOS.map((c) => c.id)).size, 69);
  for (const { id } of CENARIOS) {
    assert.match(id, /^CEN-\d{2}$/);
    const n = Number(id.slice("CEN-".length));
    assert.ok(n >= 1 && n <= MAIOR_CEN, id);
  }
});

test("spec da vitrine não conta como E", () => {
  assert.equal(camadaDoArquivo("e2e", "botao.spec.ts"), null);
  assert.equal(camadaDoArquivo("e2e", "jogador/rodada.spec.ts"), "E");
  assert.equal(camadaDoArquivo("e2e", "jogador/botao.spec.ts"), "E");
  assert.equal(camadaDoArquivo("completo", "festa-real.spec.ts"), "E");
});

test("a lista da vitrine é a dos specs que abrem a vitrine", () => {
  // um spec novo que abre a vitrine (importa `e2e/apoio.ts` ou fala com a porta 4174) e ficasse fora
  // da lista contaria como camada E sem ninguém ver; um nome velho na lista esconderia um spec do app
  const e2e = resolve(import.meta.dirname, "..", "e2e");
  const apoio = join(e2e, "apoio");
  const daVitrine = readdirSync(e2e, { recursive: true, encoding: "utf8" })
    .filter((arquivo) => arquivo.endsWith(".spec.ts"))
    .filter((arquivo) => {
      const caminho = join(e2e, arquivo);
      const fonte = readFileSync(caminho, "utf8");
      const importaApoio = [...fonte.matchAll(/from\s+"(\.[^"]+)"/g)].some(
        ([, origem]) => resolve(dirname(caminho), origem ?? "").replace(/\.ts$/, "") === apoio,
      );
      return importaApoio || fonte.includes("localhost:4174");
    })
    .map((arquivo) => relative(e2e, join(e2e, arquivo)).replaceAll("\\", "/"))
    .sort();
  assert.deepEqual(daVitrine, [...ARQUIVOS_DA_VITRINE].sort());
});
