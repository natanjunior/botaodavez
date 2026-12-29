import type { ItemPlacar, Retrato } from "@bdv/domain";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { ModuloFimMesa } from "./ModuloFimMesa.tsx";

type RetratoFim = Extract<Retrato, { tipo: "fim" }>;

function linha(
  participacaoId: string,
  nome: string,
  vitorias: number,
  melhorMs: number | null,
): ItemPlacar {
  return {
    participacaoId,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    vitorias,
    melhorMs,
  };
}

/** A mesa recebe o melhor tempo de cada um (D-51) e `eu` nulo. */
function fim(parcial: Partial<RetratoFim> = {}): RetratoFim {
  return {
    tipo: "fim",
    nomeJogo: "Natal 2026",
    placar: [
      linha("ana", "Ana", 3, 287),
      linha("maria", "Vó Maria", 1, 540),
      linha("pedro", "Pedro", 0, null),
    ],
    posicoes: [1, 2, 3],
    melhorDaNoite: {
      participacaoId: "ana",
      nome: "Ana",
      avatar: { estilo: "fun-emoji", semente: "Ana" },
      ms: 287,
    },
    eu: null,
    ...parcial,
  };
}

/** O texto que se lê: sem o desenho dos segmentos, que é `aria-hidden`. */
function legivel(el: Element | undefined): string {
  const copia = el?.cloneNode(true) as Element | undefined;
  for (const escondido of copia?.querySelectorAll("[aria-hidden='true']") ?? []) escondido.remove();
  return copia?.textContent ?? "";
}

const itensDe = (nome: string) =>
  within(screen.getByRole("list", { name: nome })).getAllByRole("listitem");

test("CEN-54 · fim da mesa com o melhor tempo de todos e o da noite", async () => {
  render(<ModuloFimMesa retrato={fim()} />);
  expect(screen.getByText("FIM DE JOGO!")).toBeDefined();
  // D-51: a mesa vê o melhor tempo de cada um; quem nunca teve tempo fica sem
  expect(itensDe("VITÓRIAS · MELHOR TEMPO").map(legivel)).toEqual([
    "1ºAna3 vitórias0,287",
    "2ºVó Maria1 vitória0,540",
    "3ºPedro0 vitórias",
  ]);
  expect(
    itensDe("VITÓRIAS · MELHOR TEMPO").some((l) => l.className.includes("lista-destaque")),
  ).toBe(false);
  expect(itensDe("MELHOR TEMPO DA NOITE").map(legivel)).toEqual(["Ana0,287"]);
});

test("FIM sem VOLTAR AOS JOGOS", () => {
  render(<ModuloFimMesa retrato={fim()} />);
  // nada é comandável depois do fim; a sidebar leva aos outros jogos
  expect(screen.queryAllByRole("button")).toEqual([]);
});

test("FIM da mesa mostra 1º, 1º, 3º", () => {
  render(
    <ModuloFimMesa
      retrato={fim({
        placar: [
          linha("ana", "Ana", 2, 300),
          linha("maria", "Vó Maria", 2, 300),
          linha("pedro", "Pedro", 1, 250),
        ],
        posicoes: [1, 1, 3],
      })}
    />,
  );
  expect(itensDe("VITÓRIAS · MELHOR TEMPO").map(legivel)).toEqual([
    "1ºAna2 vitórias0,300",
    "1ºVó Maria2 vitórias0,300",
    "3ºPedro1 vitória0,250",
  ]);
});

test("fim sem placar nem melhor tempo", () => {
  render(<ModuloFimMesa retrato={fim({ placar: [], melhorDaNoite: null })} />);
  expect(screen.getByText("Ninguém jogou")).toBeDefined();
  expect(screen.queryByRole("list", { name: "MELHOR TEMPO DA NOITE" })).toBeNull();
});

test("FIM com o rótulo VITÓRIAS · MELHOR TEMPO", () => {
  render(<ModuloFimMesa retrato={fim()} />);
  expect(screen.getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO" })).toBeDefined();
  expect(document.querySelector(".fim-mesa")).not.toBeNull();
});
