import { expect, it } from "vitest";
import { enderecoVisivel } from "./endereco.ts";

it("sem protocolo, porta só quando não é a padrão", () => {
  expect(enderecoVisivel("http://192.168.0.12:5173/KHEAM")).toBe("192.168.0.12:5173/KHEAM");
  expect(enderecoVisivel("https://botaodavez.app/KHEAM")).toBe("botaodavez.app/KHEAM");
  expect(enderecoVisivel("http://192.168.0.12:80/KHEAM/")).toBe("192.168.0.12/KHEAM");
});

it("https com 443 explícito sai sem porta", () => {
  expect(enderecoVisivel("https://botaodavez.app:443/KHEAM")).toBe("botaodavez.app/KHEAM");
});
