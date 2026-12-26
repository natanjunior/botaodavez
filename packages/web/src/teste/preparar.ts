import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { __zerarAbas } from "../aparelho/abas.ts";
import { __zerarInstalar } from "../aparelho/instalar.ts";
import { __zerarVersao } from "../aparelho/versao.ts";

// O jsdom não tem, e o RadioGroup do Radix usa dentro de um <form>.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Depois do `cleanup` (que desmonta as telas): a instância das abas da página, o estado da versão e
// o do INSTALAR são do módulo, e passariam de um teste para o outro.
afterEach(() => {
  cleanup();
  __zerarAbas();
  __zerarVersao();
  __zerarInstalar();
});
