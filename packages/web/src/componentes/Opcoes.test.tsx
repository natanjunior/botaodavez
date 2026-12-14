import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { Opcoes } from "./Opcoes";

const MODOS = [
  { valor: "revezamento", texto: "REVEZAMENTO" },
  { valor: "melhor", texto: "MELHOR TEMPO" },
  { valor: "media", texto: "MÉDIA" },
] as const;
type Modo = (typeof MODOS)[number]["valor"];

function Modos({ aoMudar, disabled }: { aoMudar?: (m: Modo) => void; disabled?: boolean }) {
  const [modo, setModo] = useState<Modo>("revezamento");
  return (
    <Opcoes
      rotulo="Modo"
      opcoes={MODOS}
      valor={modo}
      disabled={disabled}
      onMudar={(novo) => {
        aoMudar?.(novo);
        setModo(novo);
      }}
    />
  );
}
const marcadas = () => screen.getAllByRole("radio", { checked: true }).map((o) => o.textContent);

test("opções: seta troca, só uma escolhida", async () => {
  const aoMudar = vi.fn();
  render(<Modos aoMudar={aoMudar} />);
  expect(screen.getByRole("radiogroup", { name: "Modo" })).toBeDefined();
  expect(marcadas()).toEqual(["REVEZAMENTO"]);
  await userEvent.tab();
  // Com a seta solta na hora, o Radix não troca no jsdom.
  await userEvent.keyboard("{ArrowRight>}");
  await waitFor(() => expect(marcadas()).toEqual(["MELHOR TEMPO"]));
  await userEvent.keyboard("{/ArrowRight}");
  await userEvent.click(screen.getByRole("radio", { name: "MÉDIA" }));
  expect(marcadas()).toEqual(["MÉDIA"]);
  expect(aoMudar.mock.calls).toEqual([["melhor"], ["media"]]);
  const afundadas = document.querySelectorAll(".tecla-pressionada");
  expect([...afundadas].map((o) => o.textContent)).toEqual(["MÉDIA"]);
});

test("opções funcionam dentro de um formulário e não o enviam", async () => {
  const aoEnviar = vi.fn((evento: { preventDefault: () => void }) => evento.preventDefault());
  render(
    <form onSubmit={aoEnviar}>
      <Modos />
    </form>,
  );
  await userEvent.click(screen.getByRole("radio", { name: "MÉDIA" }));
  expect(marcadas()).toEqual(["MÉDIA"]);
  expect(aoEnviar).not.toHaveBeenCalled();
});

test("travadas: nenhuma responde e a escolhida continua marcada", async () => {
  const aoMudar = vi.fn();
  render(<Modos aoMudar={aoMudar} disabled />);
  await userEvent.click(screen.getByRole("radio", { name: "MÉDIA" }));
  expect(aoMudar).not.toHaveBeenCalled();
  expect(marcadas()).toEqual(["REVEZAMENTO"]);
});
