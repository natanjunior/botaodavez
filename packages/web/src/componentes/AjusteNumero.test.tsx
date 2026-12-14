import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { AjusteNumero } from "./AjusteNumero";

function Ajuste({
  inicial,
  passo,
  aoMudar,
}: {
  inicial: number;
  passo?: number;
  aoMudar: (v: number) => void;
}) {
  const [valor, setValor] = useState(inicial);
  return (
    <AjusteNumero
      rotulo="Limite"
      valor={valor}
      min={1}
      max={20}
      passo={passo}
      casas={2}
      onMudar={(novo) => {
        aoMudar(novo);
        setValor(novo);
      }}
    />
  );
}
const tecla = (nome: string) => screen.getByRole("button", { name: nome });

test("ajuste para no máximo, com o foco na tecla", async () => {
  const aoMudar = vi.fn();
  render(<Ajuste inicial={19} aoMudar={aoMudar} />);
  expect(screen.getByRole("group", { name: "Limite" })).toBeDefined();
  const mais = tecla("Aumentar Limite");
  await userEvent.click(mais);
  await userEvent.click(mais);
  expect(aoMudar.mock.calls).toEqual([[20]]);
  expect(mais.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(mais);
  expect(tecla("Diminuir Limite").hasAttribute("aria-disabled")).toBe(false);
});

test("ajuste para no mínimo, e o passo não passa do limite", async () => {
  const aoMudar = vi.fn();
  render(<Ajuste inicial={4} passo={5} aoMudar={aoMudar} />);
  await userEvent.click(tecla("Diminuir Limite"));
  await userEvent.click(tecla("Diminuir Limite"));
  expect(aoMudar.mock.calls).toEqual([[1]]);
  expect(tecla("Diminuir Limite").getAttribute("aria-disabled")).toBe("true");
});

test("o valor novo é anunciado, e é lido uma vez só", async () => {
  render(<Ajuste inicial={10} aoMudar={() => {}} />);
  const anuncio = document.querySelector("[aria-live='polite']");
  expect(anuncio?.textContent).toBe("Limite: 10");
  await userEvent.click(tecla("Aumentar Limite"));
  expect(document.querySelector("[aria-live='polite']")).toBe(anuncio);
  expect(anuncio?.textContent).toBe("Limite: 11");
  expect(screen.queryByRole("img")).toBeNull();
});

test("travado: as duas teclas ficam desabilitadas", () => {
  render(
    <AjusteNumero
      rotulo="Limite"
      valor={10}
      min={1}
      max={20}
      casas={2}
      onMudar={() => {}}
      disabled
    />,
  );
  for (const botao of screen.getAllByRole<HTMLButtonElement>("button")) {
    expect(botao.disabled).toBe(true);
  }
});

test.each([
  [0.2, 0.1, 0.3],
  [1.1, 0.1, 1.2],
  [0.3, 0.05, 0.35],
])("passo fracionário sem resto: %d + %d = %d", async (valor, passo, esperado) => {
  const aoMudar = vi.fn();
  render(
    <AjusteNumero
      rotulo="Limite"
      valor={valor}
      min={0}
      max={5}
      passo={passo}
      casas={3}
      onMudar={aoMudar}
    />,
  );
  await userEvent.click(tecla("Aumentar Limite"));
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith(esperado);
});
