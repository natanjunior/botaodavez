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
  expect(container.querySelector<HTMLElement>(".segmentos-fantasma")?.dataset.segmentos).toBe(
    "8.888",
  );
  expect(container.querySelector(".segmentos-valor")?.textContent).toBe("0.312");
});

test("o fantasma tem sempre a quantidade de dígitos pedida", () => {
  const { container } = render(<DisplayNumero valor="12" casas={3} rotulo="Rodada" />);
  expect(container.querySelector<HTMLElement>(".segmentos-fantasma")?.dataset.segmentos).toBe(
    "888",
  );
});

test("código aparece também em letra comum, e é lido uma vez só", () => {
  render(<DisplayCodigo codigo="K7M4Q" />);
  const legivel = screen.getByText("K7M4Q", { selector: ".codigo-legivel" });
  expect(legivel.closest('[aria-hidden="true"]')).not.toBeNull();
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
});

test("o fantasma do código acende todos os segmentos com til", () => {
  const { container } = render(<DisplayCodigo codigo="K7M4Q" />);
  expect(container.querySelector<HTMLElement>(".segmentos-fantasma")?.dataset.segmentos).toBe(
    "~~~~~",
  );
});

test.each(["fora", "dentro"] as const)("rótulo %s não muda o nome acessível", (lugarRotulo) => {
  render(
    <>
      <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" lugarRotulo={lugarRotulo} />
      <DisplayCodigo codigo="K7M4Q" lugarRotulo={lugarRotulo} />
    </>,
  );
  expect(screen.getByRole("img", { name: "Segundos: 0,312" })).toBeDefined();
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  for (const rotulo of ["Segundos", "CÓDIGO"]) {
    const impresso = screen.getByText(rotulo);
    expect(impresso.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(impresso.closest(".display-vidro") !== null).toBe(lugarRotulo === "dentro");
  }
});

test("sem lugarRotulo, o rótulo fica impresso no plástico", () => {
  render(<DisplayNumero valor="3" casas={2} rotulo="Rodada" />);
  expect(screen.getByText("Rodada").closest(".display-vidro")).toBeNull();
});

test("vazio mostra só os segmentos apagados e diz que está vazio", () => {
  const { container } = render(
    <>
      <DisplayNumero valor="" casas={4} rotulo="Segundos" />
      <DisplayCodigo codigo="" />
    </>,
  );
  expect(screen.getByRole("img", { name: "Segundos: vazio" })).toBeDefined();
  expect(screen.getByRole("img", { name: "Código do jogo: vazio" })).toBeDefined();
  const fantasmas = [...container.querySelectorAll<HTMLElement>(".segmentos-fantasma")];
  expect(fantasmas.map((f) => f.dataset.segmentos)).toEqual(["8888", "~~~~~"]);
  expect(container.querySelector(".segmentos-valor")?.textContent).toBe("");
  expect(container.querySelector(".codigo-legivel")).toBeNull();
});
