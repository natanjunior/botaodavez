import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { CampoCodigo, limparCodigo } from "./CampoCodigo";

test.each([
  [" k7m4q ", "K7M4Q"],
  ["k7-m4q", "K7M4Q"],
  ["K7M4Q99", "K7M4Q"],
  ["", ""],
])("CEN-08 · %j vira %j", (entrada, saida) => expect(limparCodigo(entrada)).toBe(saida));

function Codigo({ inicial = "", aoMudar }: { inicial?: string; aoMudar?: (c: string) => void }) {
  const [codigo, setCodigo] = useState(inicial);
  return (
    <CampoCodigo
      rotulo="Código do jogo"
      valor={codigo}
      onMudar={(novo) => {
        aoMudar?.(novo);
        setCodigo(novo);
      }}
    />
  );
}
const casas = () =>
  [...document.querySelectorAll(".codigo-casa")].map((casa) => casa.textContent ?? "");

test("CEN-09 · código é um campo só, com rótulo e erro ligados", () => {
  const erro = "Não achamos esse jogo. Confere o código?";
  render(<CampoCodigo rotulo="Código do jogo" valor="ZZZZZ" onMudar={() => {}} erro={erro} />);
  const campo = screen.getByRole("textbox", { name: "Código do jogo" });
  expect(campo.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(campo.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
    erro,
  );
  expect(campo.hasAttribute("maxlength")).toBe(false);
  expect(campo.getAttribute("autocapitalize")).toBe("characters");
  expect(campo.getAttribute("enterkeyhint")).toBe("go");
});

test("CEN-08 · colar o código inteiro preenche", async () => {
  const aoMudar = vi.fn();
  render(<Codigo aoMudar={aoMudar} />);
  await userEvent.click(screen.getByRole("textbox"));
  await userEvent.paste(" k7m4q ");
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith("K7M4Q");
  expect(casas()).toEqual(["K", "7", "M", "4", "Q"]);
});

test("colar um código inteiro troca o que já estava lá", async () => {
  render(<Codigo inicial="ZZZZZ" />);
  await userEvent.click(screen.getByRole("textbox"));
  await userEvent.paste("k7-m4q");
  expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("K7M4Q");
});

test("digitar, passar do fim e apagar", async () => {
  const aoMudar = vi.fn();
  render(<Codigo aoMudar={aoMudar} />);
  const campo = screen.getByRole<HTMLInputElement>("textbox");
  await userEvent.type(campo, "k7 m4qx");
  expect(campo.value).toBe("K7M4Q");
  // O espaço e a letra a mais não mudam nada, então não avisam.
  expect(aoMudar).toHaveBeenCalledTimes(5);
  await userEvent.keyboard("{Backspace}");
  expect(casas()).toEqual(["K", "7", "M", "4", ""]);
});

test.each([
  ["minúscula", "K7Q", 2, () => userEvent.keyboard("m"), "K7MQ", 3],
  ["espaço", "K7Q", 2, () => userEvent.keyboard(" "), "K7Q", 2],
  ["pedaço colado", "K7Q", 2, () => userEvent.paste("m-4"), "K7M4Q", 4],
  ["letra a mais", "K7M4Q", 1, () => userEvent.keyboard("x"), "KX7M4", 2],
])("no meio, %s: o cursor não pula para o fim", async (_nome, inicial, em, agir, valor, cursor) => {
  render(<Codigo inicial={inicial} />);
  const campo = screen.getByRole<HTMLInputElement>("textbox");
  await userEvent.click(campo);
  campo.setSelectionRange(em, em);
  await agir();
  expect(campo.value).toBe(valor);
  expect([campo.selectionStart, campo.selectionEnd]).toEqual([cursor, cursor]);
});
