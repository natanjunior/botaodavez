import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { Bloco } from "./Bloco";

test("bloco é uma região com título", () => {
  render(
    <Bloco titulo="RODADA" topo={<button type="button">SAIR</button>}>
      <p>Conteúdo</p>
    </Bloco>,
  );
  const regiao = screen.getByRole("region", { name: "RODADA" });
  expect(within(regiao).getByRole("heading", { level: 2, name: "RODADA" })).toBeDefined();
  expect(within(regiao).getByRole("button", { name: "SAIR" })).toBeDefined();
  expect(within(regiao).getByText("Conteúdo")).toBeDefined();
});
