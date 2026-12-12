import { expect, test } from "vitest";
import { VERSAO_PRODUTO } from "./index.ts";

test("versão do produto segue 2.<fase>.<ajuste>", () => {
  expect(VERSAO_PRODUTO).toMatch(/^2\.\d+\.\d+$/);
});
