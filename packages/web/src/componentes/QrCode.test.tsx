import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { QrCode } from "./QrCode";

test("qr tem nome e é um svg local", () => {
  render(<QrCode valor="https://exemplo.invalid/K7M4Q" rotulo="QR code para entrar no jogo" />);
  const qr = screen.getByRole("img", { name: "QR code para entrar no jogo" });
  expect(qr.tagName.toLowerCase()).toBe("svg");
  expect(qr.getAttribute("width")).toBe("200");
  expect(qr.querySelector("image, use")).toBeNull();
});

test("qr deixa 4 módulos de margem dos quatro lados", () => {
  render(<QrCode valor="K7M4Q" rotulo="QR" tamanho={120} />);
  const qr = screen.getByRole("img", { name: "QR" });
  expect(qr.getAttribute("width")).toBe("120");
  // Versão 1: 21 módulos, mais 4 de cada lado.
  expect(qr.getAttribute("viewBox")).toBe("0 0 29 29");
  // O primeiro traço é o topo do marcador: 7 módulos a partir da margem.
  expect(qr.querySelector("path")?.getAttribute("d")).toMatch(/^M4 4h7v1h-7z/);
});
