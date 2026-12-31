import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { CardJogo } from "./CardJogo";

const CSS = readFileSync("src/jogador/CardJogo.css", "utf8");

/** O corpo da regra `seletor { … }` no CSS do card. */
function regra(seletor: string): string {
  const inicio = CSS.indexOf(`${seletor} {`);
  expect(inicio, seletor).toBeGreaterThanOrEqual(0);
  return CSS.slice(inicio, CSS.indexOf("}", inicio));
}

test("card do jogo com conectado false mostra RECONECTANDO apagada no lugar de ONLINE", () => {
  const { container, rerender } = render(<CardJogo nomeJogo="Festa" conectado={false} />);
  expect(screen.getByText("RECONECTANDO").getAttribute("aria-hidden")).toBeNull();
  expect(screen.getByText("ONLINE").getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelector(".luz-ligada")).toBeNull();
  rerender(<CardJogo nomeJogo="Festa" conectado />);
  expect(screen.getByText("ONLINE").getAttribute("aria-hidden")).toBeNull();
  expect(screen.getByText("RECONECTANDO").getAttribute("aria-hidden")).toBe("true");
  expect(container.querySelector(".luz-ligada")).not.toBeNull();
});

test("o card tem ONLINE e RECONECTANDO no mesmo TextoFixo", () => {
  const { container } = render(<CardJogo nomeJogo="Festa" conectado />);
  const fixo = container.querySelector(".card-jogo .texto-fixo");
  expect(fixo).not.toBeNull();
  expect([...(fixo?.children ?? [])].map((filho) => filho.textContent)).toEqual([
    "ONLINE",
    "RECONECTANDO",
  ]);
  // uma linha de 44 px
  expect(regra(".card-jogo")).toContain("height: 2.75rem;");
});

test("nome de 40 letras tem text-overflow ellipsis", () => {
  const nome = "A".repeat(40);
  render(<CardJogo nomeJogo={nome} conectado />);
  const titulo = screen.getByRole("heading", { name: nome });
  expect(titulo.classList.contains("card-jogo-nome")).toBe(true);
  const estilo = regra(".card-jogo-nome");
  expect(estilo).toContain("text-overflow: ellipsis;");
  expect(estilo).toContain("white-space: nowrap;");
  expect(estilo).toContain("overflow: hidden;");
});
