import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { DisplayMensagem, type TomMensagem } from "./DisplayMensagem";

test("mensagem de vitória anuncia título e tempo", () => {
  render(
    <DisplayMensagem
      tom="vitoria"
      titulo="ANA VENCEU!"
      valor="0,312"
      avatar={{ estilo: "fun-emoji", semente: "Ana" }}
    />,
  );
  const mensagem = screen.getByRole("status");
  expect(mensagem.textContent).toContain("ANA VENCEU!");
  const tempo = within(mensagem).getByText("0,312");
  expect(tempo.closest('[aria-hidden="true"]')).toBeNull();
});

test("sem apoio, valor e avatar, fica só a frase", () => {
  const { container } = render(<DisplayMensagem tom="parada" titulo="RODADA PARADA" />);
  expect(screen.getByRole("status").textContent).toBe("RODADA PARADA");
  expect(container.querySelector(".avatar")).toBeNull();
});

test("cada tom tem um ícone próprio, para não depender da cor", () => {
  const tons: readonly TomMensagem[] = [
    "aviso",
    "vitoria",
    "empate",
    "semVencedor",
    "parada",
    "aguardando",
  ];
  const desenhos = tons.map((tom) => {
    const { container } = render(<DisplayMensagem tom={tom} titulo="Oi" />);
    return container.querySelector("svg")?.innerHTML;
  });
  expect(new Set(desenhos).size).toBe(6);
  expect(desenhos).not.toContain(undefined);
});
