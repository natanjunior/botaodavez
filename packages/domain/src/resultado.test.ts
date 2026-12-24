import { expect, test } from "vitest";
import { calcularResultado } from "./resultado.ts";
import { N, Q, t } from "./teste/util.ts";

/** Pares `[id, posicao]` da ordem, para comparar de uma vez. */
function posicoes(r: ReturnType<typeof calcularResultado>): [string, number | null][] {
  return r.ordem.map((i) => [i.participacaoId, i.posicao]);
}

test("CEN-43 · revelação", () => {
  const r = calcularResultado(["ana", "vo", "pedro"], { ana: t(312), vo: t(540), pedro: Q });
  expect(r).toMatchObject({
    tipo: "vencedor",
    vencedores: ["ana"],
    empate: null,
    ordem: [
      { participacaoId: "ana", posicao: 1 },
      { participacaoId: "vo", posicao: 2 },
      { participacaoId: "pedro", posicao: null },
    ],
  });
  expect(r.ordem[0]?.resposta).toEqual(t(312));
});

test("CEN-45 · ninguém venceu", () => {
  const r = calcularResultado(["ana", "vo", "pedro"], { ana: Q, vo: N, pedro: Q });
  expect(r.tipo).toBe("ninguem");
  expect(r.vencedores).toEqual([]);
  expect(r.empate).toBeNull();
  expect(posicoes(r)).toEqual([
    ["ana", null],
    ["pedro", null],
    ["vo", null],
  ]);
});

test("CEN-46 · empate", () => {
  const r = calcularResultado(["ana", "vo", "pedro"], { ana: t(287), vo: Q, pedro: t(287) });
  expect(r.tipo).toBe("empate");
  expect(r.empate).toBe("pendente");
  expect(r.vencedores).toEqual(["ana", "pedro"]);
  expect(posicoes(r)).toEqual([
    ["ana", 1],
    ["pedro", 1],
    ["vo", null],
  ]);
});

test("empate entre três", () => {
  const r = calcularResultado(["ana", "vo", "pedro", "bia"], {
    ana: t(300),
    vo: t(287),
    pedro: t(287),
    bia: t(287),
  });
  expect(r.tipo).toBe("empate");
  expect(r.empate).toBe("pendente");
  expect(r.vencedores).toEqual(["vo", "pedro", "bia"]);
  expect(posicoes(r)).toEqual([
    ["vo", 1],
    ["pedro", 1],
    ["bia", 1],
    ["ana", 4],
  ]);
});

test("tempo igual fora do topo não é empate", () => {
  const r = calcularResultado(["ana", "vo", "pedro"], { ana: t(200), vo: t(300), pedro: t(300) });
  expect(r.tipo).toBe("vencedor");
  expect(r.vencedores).toEqual(["ana"]);
  expect(r.empate).toBeNull();
  expect(posicoes(r)).toEqual([
    ["ana", 1],
    ["vo", 2],
    ["pedro", 2],
  ]);
});

test("CEN-33 · o último também precisa apertar", () => {
  const escalados = ["pedro", "ana", "vo"];
  const ninguem = calcularResultado(escalados, { pedro: Q, ana: Q, vo: N });
  expect(ninguem.tipo).toBe("ninguem");
  expect(ninguem.vencedores).toEqual([]);

  const vo = calcularResultado(escalados, { pedro: Q, ana: Q, vo: t(400) });
  expect(vo.tipo).toBe("vencedor");
  expect(vo.vencedores).toEqual(["vo"]);
  expect(posicoes(vo)).toEqual([
    ["vo", 1],
    ["pedro", null],
    ["ana", null],
  ]);
});

test("queimou antes de não apertou", () => {
  const r = calcularResultado(["ana", "vo", "pedro", "bia"], {
    ana: N,
    vo: Q,
    pedro: t(500),
    bia: Q,
  });
  expect(r.ordem.map((i) => [i.participacaoId, i.resposta.tipo])).toEqual([
    ["pedro", "tempo"],
    ["vo", "queimou"],
    ["bia", "queimou"],
    ["ana", "naoApertou"],
  ]);
});

test("escalado sem resposta fica fora da ordem", () => {
  const r = calcularResultado(["ana", "vo", "pedro"], { vo: t(400) });
  expect(posicoes(r)).toEqual([["vo", 1]]);
  expect(r.vencedores).toEqual(["vo"]);
});
