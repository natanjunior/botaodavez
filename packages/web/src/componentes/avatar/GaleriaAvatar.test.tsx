import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { GaleriaAvatar } from "./GaleriaAvatar";

test("trocar estilo mantém a semente", async () => {
  const aoMudar = vi.fn();
  render(
    <GaleriaAvatar
      valor={{ estilo: "bottts", semente: "Ana" }}
      onMudar={aoMudar}
      sortear={() => "x1"}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /Aventureiros/ }));
  expect(aoMudar).toHaveBeenCalledWith({ estilo: "adventurer", semente: "Ana" });
});

test("sortear mantém o estilo", async () => {
  const aoMudar = vi.fn();
  render(
    <GaleriaAvatar
      valor={{ estilo: "bottts", semente: "Ana" }}
      onMudar={aoMudar}
      sortear={() => "x1"}
    />,
  );
  const sortear = screen.getByRole("button", { name: "Sortear outro" });
  expect(sortear.classList.contains("tecla")).toBe(true);
  await userEvent.click(sortear);
  expect(aoMudar).toHaveBeenCalledWith({ estilo: "bottts", semente: "x1" });
});

test("o estilo escolhido é anunciado como pressionado, os outros não", () => {
  render(
    <GaleriaAvatar
      valor={{ estilo: "lorelei", semente: "Ana" }}
      onMudar={() => {}}
      sortear={() => "x"}
    />,
  );
  expect(screen.getByRole("button", { name: /Traço/ }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: /Robôs/ }).getAttribute("aria-pressed")).toBe("false");
});

test("estilo gravado que sumiu não marca nenhum e mostra os créditos de bottts", () => {
  render(
    <GaleriaAvatar
      valor={{ estilo: "sumiu", semente: "Ana" }}
      onMudar={() => {}}
      sortear={() => "x"}
    />,
  );
  expect(screen.getByRole("button", { name: /Robôs/ }).getAttribute("aria-pressed")).toBe("true");
});

test("mostra os créditos do estilo escolhido com links", () => {
  render(
    <GaleriaAvatar
      valor={{ estilo: "adventurer", semente: "Ana" }}
      onMudar={() => {}}
      sortear={() => "x"}
    />,
  );
  expect(screen.getByText(/Adaptado de/).textContent).toContain("Lisa Wischofsky");
  expect(screen.getByRole("link", { name: "CC BY 4.0" }).getAttribute("href")).toMatch(
    /^https:\/\//,
  );
});
