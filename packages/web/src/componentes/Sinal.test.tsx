import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Sinal, TEXTO_SINAL, type TipoSinal } from "./Sinal";

const TEXTOS: readonly (readonly [TipoSinal, string])[] = [
  ["online", "Online"],
  ["segundoPlano", "Tela apagada"],
  ["reconectando", "Reconectando"],
  ["offline", "Offline"],
  ["apertou", "Já apertou"],
  ["aguardando", "Aguardando"],
  ["queimou", "Queimou"],
  ["naoApertou", "Não apertou"],
];

test.each(TEXTOS)("CEN-58 · sinal %s tem o texto %s", (tipo, texto) => {
  expect(TEXTO_SINAL[tipo]).toBe(texto);
  render(<Sinal tipo={tipo} />);
  expect(screen.getByRole("img", { name: texto })).toBeDefined();
});

test("com texto visível, o desenho vira decorativo e o texto é lido uma vez", () => {
  const { container } = render(<Sinal tipo="online" comTexto />);
  expect(container.textContent).toBe("Online");
  expect(screen.queryByRole("img")).toBeNull();
  expect(container.querySelector("[data-forma]")?.getAttribute("aria-hidden")).toBe("true");
});

test("cada sinal tem forma própria", () => {
  const formas = TEXTOS.map(([tipo]) => {
    const { container, unmount } = render(<Sinal tipo={tipo} />);
    const forma = container.querySelector("[data-forma]");
    const lido = { nome: forma?.getAttribute("data-forma"), desenho: forma?.innerHTML };
    unmount();
    return lido;
  });
  expect(new Set(formas.map((f) => f.nome)).size).toBe(8);
  expect(new Set(formas.map((f) => f.desenho)).size).toBe(8);
});
