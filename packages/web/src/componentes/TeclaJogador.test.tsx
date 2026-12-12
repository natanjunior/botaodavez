import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { TeclaJogador } from "./TeclaJogador";

const avatar = { estilo: "bottts", semente: "Ana" };

test("anuncia nome, presença e escalação", async () => {
  const aoAlternar = vi.fn();
  render(
    <TeclaJogador nome="Ana" avatar={avatar} presenca="online" escalado onAlternar={aoAlternar} />,
  );
  const botao = screen.getByRole("button", { name: "Ana, Online" });
  expect(botao.getAttribute("aria-pressed")).toBe("true");
  await userEvent.click(botao);
  expect(aoAlternar).toHaveBeenCalledTimes(1);
});

test("offline continua clicável", async () => {
  const aoAlternar = vi.fn();
  render(
    <TeclaJogador
      nome="Ana"
      avatar={avatar}
      presenca="offline"
      escalado={false}
      onAlternar={aoAlternar}
    />,
  );
  const botao = screen.getByRole("button", { name: "Ana, Offline" });
  expect(botao.getAttribute("aria-pressed")).toBe("false");
  await userEvent.click(botao);
  expect(aoAlternar).toHaveBeenCalledTimes(1);
});

test("nome largo fica inteiro no title", () => {
  const nome = "WWWWWWWWWWWWWWWWWWWW";
  render(
    <TeclaJogador
      nome={nome}
      avatar={avatar}
      presenca="online"
      escalado={false}
      onAlternar={() => {}}
    />,
  );
  expect(screen.getByRole("button").getAttribute("title")).toBe(nome);
});

test("o nome aparece como foi digitado e ESCALADO só quando escalado", () => {
  const { rerender } = render(
    <TeclaJogador
      nome="Vó Maria 👵🏽🎉"
      avatar={avatar}
      presenca="online"
      escalado={false}
      onAlternar={() => {}}
    />,
  );
  expect(screen.getByText("Vó Maria 👵🏽🎉")).toBeTruthy();
  expect(screen.queryByText("ESCALADO")).toBeNull();
  rerender(
    <TeclaJogador
      nome="Vó Maria 👵🏽🎉"
      avatar={avatar}
      presenca="online"
      escalado
      onAlternar={() => {}}
    />,
  );
  expect(screen.getByText("ESCALADO").getAttribute("aria-hidden")).toBe("true");
});
