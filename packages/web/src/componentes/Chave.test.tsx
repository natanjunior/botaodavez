import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Chave } from "./Chave";

test("chave alterna e mostra o estado em texto", async () => {
  const aoMudar = vi.fn();
  render(<Chave rotulo="Som" ligada={false} onMudar={aoMudar} />);
  await userEvent.click(screen.getByRole("switch", { name: "Som" }));
  expect(aoMudar).toHaveBeenCalledWith(true);
  expect(screen.getByText("Desligado")).toBeDefined();
});

test("chave mostra Ligado quando ligada", () => {
  render(<Chave rotulo="Som" ligada onMudar={() => {}} />);
  expect(screen.getByText("Ligado")).toBeDefined();
});

test("chave responde ao espaço e, desabilitada, não responde", async () => {
  const aoMudar = vi.fn();
  const { rerender } = render(<Chave rotulo="Som" ligada={false} onMudar={aoMudar} />);
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole("switch", { name: "Som" }));
  await userEvent.keyboard(" ");
  expect(aoMudar).toHaveBeenCalledWith(true);
  aoMudar.mockClear();
  rerender(<Chave rotulo="Som" ligada={false} onMudar={aoMudar} desabilitada />);
  await userEvent.click(screen.getByRole("switch", { name: "Som" }));
  expect(aoMudar).toHaveBeenCalledTimes(0);
});
