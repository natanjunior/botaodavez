import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { __trocarArmazenamento, armazenamentoSeguro } from "./armazenamento.ts";

const bloqueado = () => {
  throw new DOMException("x", "SecurityError");
};
const cheio = () => {
  throw new DOMException("x", "QuotaExceededError");
};

beforeEach(() => {
  localStorage.clear();
  __trocarArmazenamento(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  __trocarArmazenamento(null);
});

test("usa o localStorage quando funciona", () => {
  const armazenamento = armazenamentoSeguro();
  expect(armazenamentoSeguro()).toBe(armazenamento);
  armazenamento.setItem("a", "1");
  expect(localStorage.getItem("a")).toBe("1");
  localStorage.setItem("b", "2");
  expect(armazenamento.getItem("b")).toBe("2");
  armazenamento.removeItem("a");
  expect(localStorage.getItem("a")).toBeNull();
  armazenamento.clear();
  expect(localStorage.length).toBe(0);
});

test("acesso ao localStorage lançando SecurityError cai na memória", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(bloqueado);
  const armazenamento = armazenamentoSeguro();
  expect(armazenamento.getItem("a")).toBeNull();
  armazenamento.setItem("a", "1");
  expect(armazenamento.getItem("a")).toBe("1");
  expect(armazenamento.length).toBe(1);
  expect(armazenamento.key(0)).toBe("a");
  armazenamento.removeItem("a");
  expect(armazenamento.getItem("a")).toBeNull();
  expect(armazenamento.length).toBe(0);
  expect(armazenamento.key(0)).toBeNull();
});

test("setItem lançando QuotaExceededError cai na memória e o valor continua legível", () => {
  localStorage.setItem("a", "velho");
  const gravar = vi.spyOn(Storage.prototype, "setItem").mockImplementation(cheio);
  const armazenamento = armazenamentoSeguro();
  armazenamento.setItem("a", "novo");
  expect(armazenamento.getItem("a")).toBe("novo");
  // quando volta a caber, o localStorage manda outra vez
  gravar.mockRestore();
  armazenamento.setItem("a", "outro");
  expect(localStorage.getItem("a")).toBe("outro");
  localStorage.setItem("a", "de outra aba");
  expect(armazenamento.getItem("a")).toBe("de outra aba");
});

test("getItem lançando devolve o da memória ou null", () => {
  localStorage.setItem("guardado", "1");
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(bloqueado);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(cheio);
  const armazenamento = armazenamentoSeguro();
  expect(armazenamento.getItem("guardado")).toBeNull();
  armazenamento.setItem("a", "1");
  expect(armazenamento.getItem("a")).toBe("1");
});

test("removeItem lançando não deixa o valor voltar", () => {
  localStorage.setItem("a", "1");
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(bloqueado);
  const armazenamento = armazenamentoSeguro();
  armazenamento.removeItem("a");
  expect(armazenamento.getItem("a")).toBeNull();
  expect(armazenamento.length).toBe(0);
});

test("key e length juntam o localStorage e a reserva sem repetir", () => {
  localStorage.setItem("a", "1");
  localStorage.setItem("b", "1");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(cheio);
  const armazenamento = armazenamentoSeguro();
  armazenamento.setItem("b", "2");
  armazenamento.setItem("c", "3");
  const chaves = Array.from({ length: armazenamento.length }, (_, i) => armazenamento.key(i));
  expect(chaves.sort()).toEqual(["a", "b", "c"]);
  armazenamento.clear();
  expect(armazenamento.length).toBe(0);
  expect(localStorage.length).toBe(0);
});
