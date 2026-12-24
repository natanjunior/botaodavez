import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { expect, test } from "vitest";
import { Aviso } from "./Aviso";
import { Sinal } from "./Sinal";

test("aviso anuncia o texto, não a tecla", () => {
  render(
    <Aviso
      tipo="alerta"
      texto="Ana está offline"
      acao={<button type="button">JOGAR SEM A ANA</button>}
    />,
  );
  expect(screen.getByRole("status").textContent).toBe("Ana está offline");
  expect(screen.getByRole("button", { name: "JOGAR SEM A ANA" })).toBeDefined();
});

test("trocar o aviso mantém a mesma região, para o leitor de tela anunciar", () => {
  const { rerender } = render(<Aviso tipo="alerta" texto="Reconectando…" />);
  const regiao = screen.getByRole("status");
  rerender(<Aviso tipo="certo" texto="Conectado" />);
  expect(screen.getByRole("status")).toBe(regiao);
  expect(regiao.textContent).toBe("Conectado");
});

test("cada tipo tem um ícone próprio, para não depender da cor", () => {
  const desenhos = (["info", "alerta", "certo", "reconectando"] as const).map((tipo) => {
    const { container } = render(<Aviso tipo={tipo} texto="Oi" />);
    return container.querySelector("svg")?.innerHTML;
  });
  expect(new Set(desenhos).size).toBe(4);
  expect(desenhos).not.toContain(undefined);
});

test("reconectando tem no aviso o mesmo símbolo da lista", () => {
  const desenho = (peca: ReactElement) =>
    render(peca).container.querySelector("svg")?.innerHTML ?? "sem desenho";
  expect(desenho(<Aviso tipo="reconectando" texto="Reconectando…" />)).toBe(
    desenho(<Sinal tipo="reconectando" />),
  );
});
