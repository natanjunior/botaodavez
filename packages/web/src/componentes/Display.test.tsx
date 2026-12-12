import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DisplayCodigo, DisplayNumero } from "./Display";

test("display lê rótulo e valor, sem ler os segmentos apagados", () => {
  render(<DisplayNumero valor="0,312" casas={4} rotulo="Tempo em segundos" />);
  expect(screen.getByRole("img", { name: "Tempo em segundos: 0,312" })).toBeDefined();
});

test("a DSEG7 não tem vírgula: desenha ponto sobre o fantasma 8.888", () => {
  const { container } = render(
    <DisplayNumero valor="0,312" casas={4} rotulo="Tempo em segundos" />,
  );
  expect(container.querySelector<HTMLElement>(".display-fantasma")?.dataset.segmentos).toBe(
    "8.888",
  );
  expect(container.querySelector(".display-valor")?.textContent).toBe("0.312");
});

test("o fantasma tem sempre a quantidade de dígitos pedida", () => {
  const { container } = render(<DisplayNumero valor="12" casas={3} rotulo="Rodada" />);
  expect(container.querySelector<HTMLElement>(".display-fantasma")?.dataset.segmentos).toBe("888");
});

test("código aparece também em letra comum", () => {
  render(<DisplayCodigo codigo="K7M4Q" />);
  expect(screen.getByText("K7M4Q", { selector: ".codigo-legivel" })).toBeDefined();
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
});

test("o fantasma do código acende todos os segmentos com til", () => {
  const { container } = render(<DisplayCodigo codigo="K7M4Q" />);
  expect(container.querySelector<HTMLElement>(".display-fantasma")?.dataset.segmentos).toBe(
    "~~~~~",
  );
});
