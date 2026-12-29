import { expect, test } from "vitest";
import { enderecoVisivel } from "./endereco.ts";

test("enderecoVisivel tira o protocolo, a porta padrão e a barra final", () => {
  expect(enderecoVisivel("http://192.168.0.12:5173/KHEAM")).toBe("192.168.0.12:5173/KHEAM");
  expect(enderecoVisivel("https://botaodavez.app/KHEAM")).toBe("botaodavez.app/KHEAM");
  expect(enderecoVisivel("https://botaodavez.app:443/KHEAM/")).toBe("botaodavez.app/KHEAM");
});
