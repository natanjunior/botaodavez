import { render, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { DisplayMensagem, type TomMensagem } from "./DisplayMensagem";

test("montada já com texto, a região nasce vazia e a frase chega depois, para ser anunciada", async () => {
  const { container } = render(
    <DisplayMensagem tom="vitoria" titulo="ANA VENCEU!" valor="0,312" />,
  );
  const regiao = screen.getByRole("status");
  expect(regiao.textContent).toBe("");
  expect(container.querySelector(".mensagem-titulo")?.textContent).toBe("ANA VENCEU!");
  await waitFor(() => expect(regiao.textContent).toBe("ANA VENCEU! 0,312."));
  expect(screen.getByRole("status")).toBe(regiao);
});

test("trocar a mensagem mantém a mesma região", async () => {
  const { rerender } = render(<DisplayMensagem tom="aguardando" titulo="Aguardando…" />);
  const regiao = screen.getByRole("status");
  await waitFor(() => expect(regiao.textContent).toBe("Aguardando…"));
  rerender(<DisplayMensagem tom="empate" titulo="EMPATE!" apoio="Ana e Pedro" valor="0,287" />);
  expect(screen.getByRole("status")).toBe(regiao);
  expect(regiao.textContent).toBe("EMPATE! Ana e Pedro. 0,287.");
});

test("mensagem de vitória anuncia título e tempo, e o desenho não é lido duas vezes", async () => {
  const { container } = render(
    <DisplayMensagem
      tom="vitoria"
      titulo="ANA VENCEU!"
      valor="0,312"
      avatar={{ estilo: "fun-emoji", semente: "Ana" }}
    />,
  );
  const mensagem = screen.getByRole("status");
  await waitFor(() => expect(mensagem.textContent).toBe("ANA VENCEU! 0,312."));
  expect(mensagem.closest('[aria-hidden="true"]')).toBeNull();
  expect(container.querySelector(".mensagem-grade")?.getAttribute("aria-hidden")).toBe("true");
});

test("sem apoio, valor e avatar, fica só a frase", async () => {
  const { container } = render(<DisplayMensagem tom="parada" titulo="RODADA PARADA" />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("RODADA PARADA."));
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
