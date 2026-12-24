import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { AcaoEstado } from "./AcaoEstado";

const ESCALAR = {
  acoes: ["ESCALAR", "REMOVER"],
  estados: ["NÃO ESCALADO", "ESCALADO"],
  contexto: "Ana",
} as const;
const descricao = (tecla: HTMLElement) =>
  (tecla.getAttribute("aria-describedby") ?? "").split(" ").map((id) => {
    const alvo = document.getElementById(id)?.cloneNode(true);
    if (!(alvo instanceof HTMLElement)) return "";
    for (const oculto of alvo.querySelectorAll("[aria-hidden='true']")) oculto.remove();
    return alvo.textContent;
  });

test("ação + estado: nome da tecla é a ação com o contexto", async () => {
  const aoMudar = vi.fn();
  render(<AcaoEstado {...ESCALAR} ligado={false} onMudar={aoMudar} />);
  const tecla = screen.getByRole("button", { name: "ESCALAR Ana" });
  expect(descricao(tecla)).toEqual(["NÃO ESCALADO"]);
  expect(tecla.classList.contains("tecla-pressionada")).toBe(false);
  await userEvent.click(tecla);
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith(true);
  expect(tecla.hasAttribute("aria-pressed")).toBe(false);
});

test("ligada: a tecla fica pressionada e os dois textos mudam", async () => {
  const aoMudar = vi.fn();
  const { rerender } = render(<AcaoEstado {...ESCALAR} ligado={false} onMudar={aoMudar} />);
  const tecla = screen.getByRole("button");
  rerender(<AcaoEstado {...ESCALAR} ligado onMudar={aoMudar} />);
  expect(screen.getByRole("button", { name: "REMOVER Ana" })).toBe(tecla);
  expect(descricao(tecla)).toEqual(["ESCALADO"]);
  expect(tecla.classList.contains("tecla-pressionada")).toBe(true);
  expect(tecla.hasAttribute("aria-pressed")).toBe(false);
  await userEvent.click(tecla);
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith(false);
});

test("travada: não muda, e o motivo se soma ao estado", async () => {
  const aoMudar = vi.fn();
  const { rerender } = render(
    <AcaoEstado {...ESCALAR} ligado onMudar={aoMudar} motivo="Rodada em andamento" />,
  );
  const tecla = screen.getByRole("button", { name: "REMOVER Ana" });
  await userEvent.click(tecla);
  expect(descricao(tecla)).toEqual(["ESCALADO", "Rodada em andamento"]);
  rerender(<AcaoEstado {...ESCALAR} ligado onMudar={aoMudar} disabled />);
  await userEvent.click(tecla);
  expect(aoMudar).not.toHaveBeenCalled();
});

test("o estado é uma região viva só, sempre a mesma, e descreve a tecla", () => {
  const { container, rerender } = render(
    <AcaoEstado {...ESCALAR} ligado={false} onMudar={() => {}} />,
  );
  const estado = screen.getByRole("status");
  expect(estado.textContent).toBe("NÃO ESCALADO");
  expect(screen.getByRole("button").getAttribute("aria-describedby")).toBe(estado.id);
  // A etiqueta impressa repete o estado: só para os olhos.
  expect(container.querySelector(".acao-etiqueta")?.getAttribute("aria-hidden")).toBe("true");
  rerender(<AcaoEstado {...ESCALAR} ligado onMudar={() => {}} />);
  expect(screen.getByRole("status")).toBe(estado);
  expect(estado.textContent).toBe("ESCALADO");
});
