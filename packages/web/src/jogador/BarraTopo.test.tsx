import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { BarraTopo } from "./BarraTopo";

const CSS = readFileSync("src/jogador/BarraTopo.css", "utf8");
const NATAN = { nome: "Natan", avatar: { estilo: "bottts", semente: "natan" } };

/** O corpo da regra `seletor { … }` no CSS da barra. */
function regra(seletor: string): string {
  const inicio = CSS.indexOf(`${seletor} {`);
  expect(inicio, seletor).toBeGreaterThanOrEqual(0);
  return CSS.slice(inicio, CSS.indexOf("}", inicio));
}

test("barra sem eu não tem a tecla do avatar", () => {
  render(<BarraTopo eu={null} />);
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

test("tecla do avatar tem Menu de Natan, aria-haspopup dialog e 44 px", () => {
  render(<BarraTopo eu={NATAN} aberto={false} />);
  const tecla = screen.getByRole("button", { name: "Menu de Natan" });
  expect(tecla.getAttribute("aria-haspopup")).toBe("dialog");
  expect(tecla.getAttribute("aria-expanded")).toBe("false");
  expect(tecla.classList.contains("barra-topo-avatar")).toBe(true);
  const estilo = regra(".barra-topo-avatar");
  expect(estilo).toContain("width: 2.75rem;");
  expect(estilo).toContain("height: 2.75rem;");
  // a barra mede 56 px
  expect(regra(".barra-topo")).toContain("height: 56px;");
});

test("a barra fica presa no topo", () => {
  render(<BarraTopo eu={null} />);
  expect(screen.getByRole("banner").classList.contains("barra-topo")).toBe(true);
  // a posição na tela se confere na captura; o jsdom não faz layout
  const estilo = regra(".barra-topo");
  expect(estilo).toContain("position: sticky;");
  expect(estilo).toContain("top: 0;");
});
