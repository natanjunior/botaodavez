import { render, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { Avatar } from "./Avatar";
import { gerarAvatar } from "./estilos";

test("troca rápida de semente mostra o último avatar", async () => {
  const { container, rerender } = render(
    <Avatar dados={{ estilo: "bottts", semente: "Ana" }} tamanho={48} />,
  );
  rerender(<Avatar dados={{ estilo: "bottts", semente: "Pedro" }} tamanho={48} />);
  const esperado = await gerarAvatar({ estilo: "bottts", semente: "Pedro" });
  await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe(esperado));
  expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
});

test("antes de carregar, mostra o quadrado neutro do mesmo tamanho", () => {
  const { container } = render(<Avatar dados={{ estilo: "bottts", semente: "Zé" }} tamanho={48} />);
  const el = container.firstElementChild as HTMLElement;
  expect(el.style.width).toBe("48px");
  expect(container.querySelector("img")).toBeNull();
});
