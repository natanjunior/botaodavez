import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Led } from "./Led";

test.each([
  ["online", "Online"],
  ["segundoPlano", "Tela apagada"],
  ["reconectando", "Reconectando"],
  ["offline", "Offline"],
  ["apertou", "Já apertou"],
  ["aguardando", "Aguardando"],
] as const)("CEN-58 · LED %s tem o texto %s", (estado, texto) => {
  render(<Led estado={estado} />);
  expect(screen.getByRole("img", { name: texto })).toBeDefined();
});

test("com texto visível, o símbolo vira decorativo e o texto é lido uma vez", () => {
  const { container } = render(<Led estado="online" mostrarTexto />);
  expect(screen.getByText("Online", { selector: ".led-texto" })).toBeDefined();
  expect(screen.queryByRole("img")).toBeNull();
  expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
});

test("cada estado tem uma forma própria, além da cor", () => {
  const formas = (
    ["online", "segundoPlano", "reconectando", "offline", "apertou", "aguardando"] as const
  ).map((estado) => {
    const { container, unmount } = render(<Led estado={estado} />);
    const forma = container.querySelector("[data-forma]")?.getAttribute("data-forma");
    unmount();
    return forma;
  });
  expect(new Set(formas).size).toBe(6);
});
