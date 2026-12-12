import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App.tsx";

test("mostra o nome e a versão do produto", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "Botão da Vez 2.1.0" })).toBeDefined();
});
