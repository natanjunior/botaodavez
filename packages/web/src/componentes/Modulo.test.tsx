import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Modulo } from "./Modulo";

test("módulo é uma região com o nome do título", () => {
  render(<Modulo titulo="Jogadores">x</Modulo>);
  expect(screen.getByRole("region", { name: "Jogadores" })).toBeDefined();
});

test("módulo mostra a ação ao lado do título e o conteúdo", () => {
  render(
    <Modulo titulo="Jogadores" acao={<button type="button">Convidar</button>}>
      conteúdo
    </Modulo>,
  );
  expect(screen.getByRole("button", { name: "Convidar" })).toBeDefined();
  expect(screen.getByText("conteúdo")).toBeDefined();
});

test("parafusos são decorativos e não entram na leitura", () => {
  const { container } = render(<Modulo titulo="Jogadores">x</Modulo>);
  const parafusos = container.querySelectorAll(".modulo-parafuso");
  expect(parafusos.length).toBe(4);
  for (const p of parafusos) expect(p.getAttribute("aria-hidden")).toBe("true");
});
