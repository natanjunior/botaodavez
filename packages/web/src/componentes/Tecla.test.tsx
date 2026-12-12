import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Tecla } from "./Tecla";

test("tecla responde a clique e teclado, e desabilitada não responde", async () => {
  const aoClicar = vi.fn();
  const { rerender } = render(<Tecla onClick={aoClicar}>Jogar</Tecla>);
  const tecla = screen.getByRole("button", { name: "Jogar" });
  await userEvent.click(tecla);
  await userEvent.keyboard(" ");
  expect(aoClicar).toHaveBeenCalledTimes(2);
  rerender(
    <Tecla onClick={aoClicar} disabled>
      Jogar
    </Tecla>,
  );
  await userEvent.click(tecla);
  expect(aoClicar).toHaveBeenCalledTimes(2);
});

test("tecla tem type button por padrão e marca a variante principal", () => {
  render(<Tecla variante="principal">Entrar</Tecla>);
  const tecla = screen.getByRole("button", { name: "Entrar" });
  expect(tecla.getAttribute("type")).toBe("button");
  expect(tecla.className).toContain("tecla-principal");
});
