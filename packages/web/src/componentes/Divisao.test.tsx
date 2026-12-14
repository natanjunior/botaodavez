import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { Divisao } from "./Divisao";

test("divisão é um grupo com o rótulo", () => {
  render(
    <Divisao rotulo="SOM">
      <button type="button">LIGAR</button>
    </Divisao>,
  );
  const grupo = screen.getByRole("group", { name: "SOM" });
  expect(within(grupo).getByRole("button", { name: "LIGAR" })).toBeDefined();
});
