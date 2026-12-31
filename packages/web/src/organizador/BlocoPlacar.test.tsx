import { readFileSync } from "node:fs";
import type { ItemPlacar } from "@bdv/domain";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { BlocoPlacar } from "./BlocoPlacar.tsx";

function linha(id: string, nome: string, vitorias: number, melhorMs: number | null): ItemPlacar {
  return {
    participacaoId: id,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    vitorias,
    melhorMs,
  };
}

const linhas = () => within(screen.getByRole("list", { name: "PLACAR" })).getAllByRole("listitem");

test("rótulo igual ao da main", () => {
  render(<BlocoPlacar placar={[linha("a", "Ana", 1, 287)]} />);
  expect(screen.getByRole("heading", { name: "PLACAR" })).toBeDefined();
  expect(screen.getByRole("list", { name: "PLACAR" })).toBeDefined();
  expect(screen.queryByText("VITÓRIAS · MELHOR TEMPO")).toBeNull();
});

test("posição pela D-91, como na main, mesmo sem vitória", () => {
  const posicoes = () => linhas().map((l) => l.querySelector(".lista-posicao")?.textContent);
  const { unmount } = render(
    <BlocoPlacar placar={[linha("a", "Ana", 0, null), linha("p", "Pedro", 0, null)]} />,
  );
  expect(posicoes()).toEqual(["1º", "1º"]);
  unmount();
  render(
    <BlocoPlacar
      placar={[linha("a", "Ana", 2, 300), linha("m", "Vó", 2, 300), linha("p", "Pedro", 0, null)]}
    />,
  );
  expect(posicoes()).toEqual(["1º", "1º", "3º"]);
});

test("os valores ficam no fim da linha", () => {
  render(<BlocoPlacar placar={[linha("a", "Ana", 2, 456), linha("p", "Pedro", 1, null)]} />);
  const [ana, pedro] = linhas();
  const medidas = (l: HTMLElement | undefined) =>
    [...(l?.querySelectorAll(".lista-valor > .lista-medida") ?? [])].map((m) => [
      (m.querySelector(".sr-only") ?? m.querySelector(".lista-numero"))?.textContent,
      m.querySelector(".lista-unidade")?.textContent,
    ]);
  expect(medidas(ana)).toEqual([
    ["2", "VITÓRIAS"],
    ["0,456", "MELHOR"],
  ]);
  expect(medidas(pedro)).toEqual([["1", "VITÓRIA"]]);
  expect(ana?.querySelector(".lista-detalhe")).toBeNull();
});

test("o nome de quem tem mais vitórias é dourado", () => {
  const dourados = () => linhas().map((l) => l.classList.contains("lista-dourada"));
  const { unmount } = render(
    <BlocoPlacar
      placar={[linha("a", "Ana", 2, 300), linha("m", "Vó", 2, 400), linha("p", "Pedro", 1, 200)]}
    />,
  );
  expect(dourados()).toEqual([true, true, false]);
  unmount();
  render(<BlocoPlacar placar={[linha("a", "Ana", 0, null)]} />);
  expect(dourados()).toEqual([false]);
  const css = readFileSync("src/organizador/bloco-placar.css", "utf8");
  expect(css).toMatch(/\.lista-dourada \.lista-nome \{[^}]*color: var\(--dourado\)/);
});
