import type { Retrato } from "@bdv/domain";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { ListaJogadores } from "./ListaJogadores.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const jogador = (id: string, nome: string, presenca: "online" | "offline") => ({
  participacaoId: id,
  nome,
  avatar: { estilo: "fun-emoji" as const, semente: nome },
  presenca,
  vistoPorUltimo: null,
});

test("a lista fica numa Divisao JOGADORES e o estado fica no fim da linha", () => {
  const retrato = {
    eu: "ana",
    jogadores: [jogador("ana", "Ana", "online"), jogador("fer", "Fer", "offline")],
  } as unknown as RetratoJogo;
  render(<ListaJogadores retrato={retrato} />);
  const divisao = screen.getByRole("group", { name: "JOGADORES" });
  expect(divisao.tagName).toBe("FIELDSET");
  // o título está só na legenda, sem rótulo repetido em cima do vidro
  expect(within(divisao).getAllByText("JOGADORES")).toHaveLength(1);
  const linhas = within(divisao).getAllByRole("listitem");
  expect(linhas.map((l) => l.querySelector(".lista-valor")?.textContent)).toEqual([
    "Online",
    "Offline",
  ]);
  for (const linha of linhas) {
    expect(linha.querySelector(".lista-valor svg")).not.toBeNull();
    expect(linha.querySelector(".lista-apoio")).toBeNull();
  }
  expect(linhas[0]?.classList.contains("lista-destaque")).toBe(true);
  expect(linhas[1]?.classList.contains("lista-destaque")).toBe(false);
});
