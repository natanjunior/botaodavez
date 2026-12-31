import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ProvedorToast, useToast } from "./Toast.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function Teclas() {
  const { mostrar } = useToast();
  return (
    <>
      <button type="button" onClick={() => mostrar("Link copiado")}>
        link
      </button>
      <button type="button" onClick={() => mostrar("Código copiado")}>
        código
      </button>
    </>
  );
}

function montar() {
  render(
    <ProvedorToast>
      <Teclas />
    </ProvedorToast>,
  );
}

const tocar = (nome: string) =>
  act(() => fireEvent.click(screen.getByRole("button", { name: nome })));
const passar = (ms: number) => act(() => vi.advanceTimersByTime(ms));

test("mostra o texto num status e some sozinho", () => {
  montar();
  tocar("link");
  expect(screen.getByText("Link copiado")).toBeDefined();
  // o anúncio do leitor de tela entra no quadro seguinte
  passar(100);
  expect(screen.getByRole("status").textContent).toContain("Link copiado");
  passar(2899);
  expect(screen.getByText("Link copiado")).toBeDefined();
  passar(1);
  expect(screen.queryByText("Link copiado")).toBeNull();
});

test("o mesmo texto repetido não empilha", () => {
  montar();
  tocar("link");
  tocar("link");
  tocar("link");
  expect(screen.getAllByText("Link copiado")).toHaveLength(1);
});

test("repetir o texto recomeça o tempo", () => {
  montar();
  tocar("link");
  passar(2000);
  tocar("link");
  passar(2999);
  expect(screen.getByText("Link copiado")).toBeDefined();
  passar(1);
  expect(screen.queryByText("Link copiado")).toBeNull();
});

test("textos diferentes ficam os dois", () => {
  montar();
  tocar("link");
  tocar("código");
  expect(screen.getByText("Link copiado")).toBeDefined();
  expect(screen.getByText("Código copiado")).toBeDefined();
});

test("sem atalho: o F8 não leva o foco às placas", () => {
  montar();
  tocar("link");
  act(() => fireEvent.keyDown(document, { key: "F8", code: "F8" }));
  expect(document.activeElement).toBe(document.body);
  expect(screen.getByRole("region", { name: "Avisos" })).toBeDefined();
});
