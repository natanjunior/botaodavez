import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { Aviso } from "./Aviso";

test("aviso anuncia o texto, não a tecla", () => {
  render(
    <Aviso
      tipo="alerta"
      texto="Ana está offline"
      acao={<button type="button">Jogar sem a Ana</button>}
    />,
  );
  expect(screen.getByRole("status").textContent).toBe("Ana está offline");
  expect(screen.getByRole("button", { name: "Jogar sem a Ana" })).toBeDefined();
});

test("trocar o aviso mantém a mesma região, para o leitor de tela anunciar", () => {
  const { rerender } = render(<Aviso tipo="alerta" texto="Reconectando…" />);
  const regiao = screen.getByRole("status");
  rerender(<Aviso tipo="certo" texto="Conectado" />);
  expect(screen.getByRole("status")).toBe(regiao);
  expect(regiao.textContent).toBe("Conectado");
});

test("cada tipo tem um ícone próprio, para não depender da cor", () => {
  const desenhos = (["info", "alerta", "certo"] as const).map((tipo) => {
    const { container } = render(<Aviso tipo={tipo} texto="Oi" />);
    return container.querySelector("svg")?.innerHTML;
  });
  expect(new Set(desenhos).size).toBe(3);
  expect(desenhos).not.toContain(undefined);
});
