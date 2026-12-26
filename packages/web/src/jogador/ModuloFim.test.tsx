import type { ItemPlacar, Retrato } from "@bdv/domain";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { ModuloFim } from "./ModuloFim.tsx";

type RetratoFim = Extract<Retrato, { tipo: "fim" }>;

function linha(
  participacaoId: string,
  nome: string,
  vitorias: number,
  melhorMs: number | null = null,
): ItemPlacar {
  return {
    participacaoId,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    vitorias,
    melhorMs,
  };
}

function fim(parcial: Partial<RetratoFim> = {}): RetratoFim {
  return {
    tipo: "fim",
    nomeJogo: "Natal 2026",
    // o retrato só traz o meu melhor tempo (D-26)
    placar: [
      linha("ana", "Ana", 3),
      linha("maria", "Vó Maria", 1, 540),
      linha("pedro", "Pedro", 0),
    ],
    posicoes: [1, 2, 3],
    melhorDaNoite: {
      participacaoId: "ana",
      nome: "Ana",
      avatar: { estilo: "fun-emoji", semente: "Ana" },
      ms: 287,
    },
    eu: "maria",
    ...parcial,
  };
}

/** O texto que se lê: sem o desenho dos segmentos, que é `aria-hidden`. */
function legivel(el: Element | undefined): string {
  const copia = el?.cloneNode(true) as Element | undefined;
  for (const escondido of copia?.querySelectorAll("[aria-hidden='true']") ?? []) escondido.remove();
  return copia?.textContent ?? "";
}

const linhasDoPlacar = () =>
  within(screen.getByRole("list", { name: "PLACAR" })).getAllByRole("listitem");

test("CEN-54 · FIM DE JOGO com a minha linha destacada pelo eu e o meu melhor tempo", () => {
  render(<ModuloFim retrato={fim()} aoVoltar={vi.fn()} />);
  expect(screen.getByText("FIM DE JOGO!")).toBeDefined();
  const linhas = linhasDoPlacar();
  expect(linhas.map(legivel)).toEqual([
    "1ºAna3 vitórias",
    "2ºVó Maria1 vitória0,540",
    "3ºPedro0 vitórias",
  ]);
  expect(linhas[1]?.className).toContain("lista-destaque");
  expect(linhas[0]?.className).not.toContain("lista-destaque");
  // o melhor tempo da noite, numa linha
  const melhor = within(screen.getByRole("list", { name: "MELHOR TEMPO DA NOITE" })).getAllByRole(
    "listitem",
  );
  expect(melhor.map(legivel)).toEqual(["Ana0,287"]);
});

test("FIM do celular mostra 1º, 1º, 3º para empatados", () => {
  // o celular não recebe o tempo dos outros (D-26): a posição vem pronta no retrato
  render(
    <ModuloFim
      retrato={fim({
        placar: [
          linha("ana", "Ana", 2),
          linha("maria", "Vó Maria", 2, 300),
          linha("pedro", "Pedro", 1),
        ],
        posicoes: [1, 1, 3],
      })}
      aoVoltar={vi.fn()}
    />,
  );
  expect(linhasDoPlacar().map(legivel)).toEqual([
    "1ºAna2 vitórias",
    "1ºVó Maria2 vitórias0,300",
    "3ºPedro1 vitória",
  ]);
});

test("quem nunca apertou tem a linha destacada sem tempo", () => {
  render(<ModuloFim retrato={fim({ eu: "pedro" })} aoVoltar={vi.fn()} />);
  const minha = linhasDoPlacar()[2];
  expect(minha?.className).toContain("lista-destaque");
  expect(legivel(minha)).toBe("3ºPedro0 vitórias");
});

test("placar vazio e sem melhor tempo", () => {
  render(
    <ModuloFim retrato={fim({ placar: [], melhorDaNoite: null, eu: null })} aoVoltar={vi.fn()} />,
  );
  expect(screen.getByText("Ninguém jogou")).toBeDefined();
  expect(screen.queryByRole("list", { name: "MELHOR TEMPO DA NOITE" })).toBeNull();
});

test("VOLTAR AO INÍCIO só navega", async () => {
  const aoVoltar = vi.fn();
  render(<ModuloFim retrato={fim()} aoVoltar={aoVoltar} />);
  // a única tecla: nada de jogo depois do fim
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["VOLTAR AO INÍCIO"]);
  await userEvent.click(screen.getByRole("button", { name: "VOLTAR AO INÍCIO" }));
  expect(aoVoltar).toHaveBeenCalledOnce();
});
