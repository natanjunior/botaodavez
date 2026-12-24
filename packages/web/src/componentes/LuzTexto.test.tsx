import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { LuzTexto } from "./LuzTexto";

test("luz mostra o texto do estado e reserva o maior", () => {
  const { rerender } = render(<LuzTexto ligada={false} />);
  expect(screen.getByText("OFFLINE").getAttribute("aria-hidden")).toBeNull();
  expect(screen.getByText("ONLINE").getAttribute("aria-hidden")).toBe("true");
  rerender(<LuzTexto ligada />);
  expect(screen.getByText("ONLINE").getAttribute("aria-hidden")).toBeNull();
  expect(screen.getByText("OFFLINE").getAttribute("aria-hidden")).toBe("true");
});

test("luz aceita outros textos", () => {
  render(<LuzTexto ligada textos={["LIGADO", "DESLIGADO"]} />);
  expect(screen.getByText("LIGADO").getAttribute("aria-hidden")).toBeNull();
});
