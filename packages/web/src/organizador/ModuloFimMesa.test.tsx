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
  const aoVoltar = vi.fn();
  render(<ModuloFimMesa retrato={fim()} aoVoltar={aoVoltar} />);
  expect(screen.getByText("FIM DE JOGO!")).toBeDefined();
  // D-51: a mesa vê o melhor tempo de cada um; quem nunca teve tempo fica sem
  expect(itensDe("PLACAR").map(legivel)).toEqual([
    "1ºAna3 vitórias0,287",
    "2ºVó Maria1 vitória0,540",
    "3ºPedro0 vitórias",
  ]);
  expect(itensDe("PLACAR").some((l) => l.className.includes("lista-destaque"))).toBe(false);
  expect(itensDe("MELHOR TEMPO DA NOITE").map(legivel)).toEqual(["Ana0,287"]);
  // nada é comandável depois do fim: só voltar
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["VOLTAR AOS JOGOS"]);
  await userEvent.click(screen.getByRole("button", { name: "VOLTAR AOS JOGOS" }));
  expect(aoVoltar).toHaveBeenCalledOnce();
});

test("fim sem placar nem melhor tempo", () => {
  render(<ModuloFimMesa retrato={fim({ placar: [], melhorDaNoite: null })} aoVoltar={vi.fn()} />);
  expect(screen.getByText("Ninguém jogou")).toBeDefined();
  expect(screen.queryByRole("list", { name: "MELHOR TEMPO DA NOITE" })).toBeNull();
});
