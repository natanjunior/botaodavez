import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Segmentos, ValorSegmentos } from "./Segmentos";

function partes(container: HTMLElement) {
  const valor = container.querySelector<HTMLElement>(".segmentos-valor");
  const fantasma = container.querySelector<HTMLElement>(".segmentos-fantasma");
  if (!valor || !fantasma) throw new Error("sem segmentos");
  return { valor, fantasma };
}

test("0,312 tem a casa da vírgula com data-virgula e o ponto da fonte", () => {
  const { container } = render(<Segmentos valor="0,312" casas={4} />);
  const { valor } = partes(container);
  const casa = valor.querySelector<HTMLElement>("[data-virgula]");
  expect(casa).not.toBeNull();
  // A DSEG7 desenha o ponto, logo antes da casa; a cauda vem do CSS e não é texto.
  expect(casa?.textContent).toBe("");
  expect(casa?.previousSibling?.textContent).toBe("0.");
  expect(casa?.nextSibling?.textContent).toBe("312");
  expect(valor.textContent).toBe("0.312");
});

test("o nome acessível continua 0,312", () => {
  render(
    <button type="button">
      <ValorSegmentos valor="0,312" />
    </button>,
  );
  // O desenho é aria-hidden: o leitor ouve só o texto escondido, com a vírgula.
  const botao = screen.getByRole("button", { name: "0,312" });
  expect(botao.querySelector('[aria-hidden="true"] [data-virgula]')).not.toBeNull();
});

test("10,000 tem uma vírgula só", () => {
  const { container } = render(<Segmentos valor="10,000" casas={5} />);
  const { valor, fantasma } = partes(container);
  expect(valor.querySelectorAll("[data-virgula]")).toHaveLength(1);
  expect(fantasma.querySelectorAll("[data-virgula]")).toHaveLength(1);
  expect(valor.textContent).toBe("10.000");
});

test("o fantasma tem a cauda apagada", () => {
  const { container } = render(<Segmentos valor="0,312" casas={4} />);
  const { fantasma } = partes(container);
  expect(fantasma.dataset.segmentos).toBe("8.888");
  const casa = fantasma.querySelector<HTMLElement>("[data-virgula]");
  expect(casa).not.toBeNull();
  // O fantasma continua fora do HTML: o desenho sai dos atributos, na cor apagada do fantasma.
  const antes = casa?.previousElementSibling as HTMLElement | null;
  const depois = casa?.nextElementSibling as HTMLElement | null;
  expect([antes?.dataset.segmentos, depois?.dataset.segmentos]).toEqual(["8.", "888"]);
  expect(fantasma.textContent).toBe("");
});

test("valor sem vírgula não tem data-virgula", () => {
  const { container } = render(
    <>
      <Segmentos valor="12" casas={3} />
      <Segmentos valor="" casas={4} />
      <Segmentos valor="K7M4Q" casas={5} tipo="codigo" />
    </>,
  );
  expect(container.querySelector("[data-virgula]")).toBeNull();
});
