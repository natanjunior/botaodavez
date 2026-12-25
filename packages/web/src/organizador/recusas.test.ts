import type { Recusa } from "@bdv/domain";
import { expect, test } from "vitest";
import { destinoDaRecusa } from "./recusas.ts";

test("recusas de toque duplo são silenciosas", () => {
  const silenciosas: Recusa["codigo"][] = [
    "participacaoInexistente",
    "semRodada",
    "respostaDuplicada",
    "semEmpate",
    "rodadaEmAndamento",
    "rodadaFechada",
    "minimoDois",
    "escaladoIndisponivel",
    "jogoEncerrado",
  ];
  for (const codigo of silenciosas) expect(destinoDaRecusa(codigo), codigo).toBe("silenciosa");
});

test("nomeInvalido vai para o campo", () => {
  expect(destinoDaRecusa("nomeInvalido")).toBe("nomeInvalido");
});

test("semPermissao é genérica", () => {
  const genericas: Recusa["codigo"][] = [
    "semPermissao",
    "nomeEmUso",
    "jaAtivo",
    "jaPendente",
    "naoEscalado",
    "respostaInvalida",
  ];
  for (const codigo of genericas) expect(destinoDaRecusa(codigo), codigo).toBe("generica");
});
