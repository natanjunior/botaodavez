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

const posicoes = () =>
  within(screen.getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO" }))
    .getAllByRole("listitem")
    .map((l) => l.querySelector(".lista-posicao")?.textContent ?? null);

test("rótulo VITÓRIAS · MELHOR TEMPO", () => {
  render(<BlocoPlacar placar={[linha("a", "Ana", 1, 287)]} />);
  expect(screen.getByRole("heading", { name: "PLACAR" })).toBeDefined();
  expect(screen.getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO" })).toBeDefined();
});

test("sem posição enquanto ninguém venceu e com posição pela D-91 depois", () => {
  const { unmount } = render(
    <BlocoPlacar placar={[linha("a", "Ana", 0, null), linha("p", "Pedro", 0, null)]} />,
  );
  expect(posicoes()).toEqual([null, null]);
  unmount();
  render(
    <BlocoPlacar
      placar={[linha("a", "Ana", 2, 300), linha("m", "Vó", 2, 300), linha("p", "Pedro", 0, null)]}
    />,
  );
  expect(posicoes()).toEqual(["1º", "1º", "3º"]);
});
