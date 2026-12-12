import { expect, test } from "vitest";
import { descreverServidor } from "./index.ts";

test("servidor enxerga o domínio", () => {
  expect(descreverServidor()).toBe("Botão da Vez 2.1.0");
});
