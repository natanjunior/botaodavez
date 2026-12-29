import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as foco from "../componentes/foco.ts";
import { TeclaInstalar } from "./TeclaInstalar.tsx";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";

function oferecer(outcome: "accepted" | "dismissed") {
  const prompt = vi.fn(async () => ({ outcome }));
  const evento = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
  act(() => {
    window.dispatchEvent(evento);
  });
  return prompt;
}

const tecla = () => screen.queryByRole("button", { name: "INSTALAR O APP" });

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
});

test("sem prompt e fora do iPhone não desenha nada", () => {
  const { container } = render(<TeclaInstalar />);
  expect(container.innerHTML).toBe("");
});

test("no Android, INSTALAR O APP chama prompt e some depois de appinstalled", async () => {
  const usuario = userEvent.setup();
  render(<TeclaInstalar />);
  const prompt = oferecer("accepted");
  await usuario.click(screen.getByRole("button", { name: "INSTALAR O APP" }));
  expect(prompt).toHaveBeenCalledTimes(1);
  act(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(tecla()).toBeNull();
});

test("recusar o prompt esconde por 30 dias", async () => {
  const usuario = userEvent.setup();
  render(<TeclaInstalar />);
  oferecer("dismissed");
  await usuario.click(screen.getByRole("button", { name: "INSTALAR O APP" }));
  expect(tecla()).toBeNull();
  expect(Number(localStorage.getItem("bdv:instalar"))).toBeGreaterThan(0);
  // o navegador oferece de novo: continua escondida
  oferecer("dismissed");
  expect(tecla()).toBeNull();
});

test("no iPhone abre os dois passos com o desenho do Compartilhar e FECHAR fecha", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  const usuario = userEvent.setup();
  render(<TeclaInstalar />);
  expect(screen.queryByRole("heading", { name: "INSTALAR NO IPHONE" })).toBeNull();
  const abrir = screen.getByRole("button", { name: "INSTALAR O APP" });
  expect(abrir.getAttribute("aria-expanded")).toBe("false");
  await usuario.click(abrir);
  expect(abrir.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("heading", { name: "INSTALAR NO IPHONE" })).toBeDefined();
  const passos = screen.getAllByRole("listitem");
  expect(passos.map((p) => p.textContent)).toEqual([
    "Toque em Compartilhar",
    "Depois em Adicionar à Tela de Início",
  ]);
  expect(passos[0]?.querySelector("svg.icone")).not.toBeNull();
  await usuario.click(screen.getByRole("button", { name: "FECHAR" }));
  expect(screen.queryByRole("heading", { name: "INSTALAR NO IPHONE" })).toBeNull();
  expect(tecla()).toBeNull();
  expect(Number(localStorage.getItem("bdv:instalar"))).toBeGreaterThan(0);
});

test("no app instalado não mostra", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
  try {
    render(<TeclaInstalar />);
    expect(tecla()).toBeNull();
  } finally {
    Reflect.deleteProperty(navigator, "standalone");
  }
});

/** A tecla no pé de uma tela de verdade: um `main` com o bloco da tela antes dela. */
function NaTela() {
  return (
    <main>
      <section className="bloco">
        <h2 className="bloco-titulo">SALA</h2>
      </section>
      <TeclaInstalar />
    </main>
  );
}

test("no iPhone, depois do FECHAR o foco vai ao título da tela pelo focar, não ao body", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  const focar = vi.spyOn(foco, "focar");
  const usuario = userEvent.setup();
  render(<NaTela />);
  await usuario.click(screen.getByRole("button", { name: "INSTALAR O APP" }));
  await usuario.click(screen.getByRole("button", { name: "FECHAR" }));
  expect(tecla()).toBeNull();
  const titulo = screen.getByRole("heading", { name: "SALA" });
  expect(focar).toHaveBeenLastCalledWith(titulo);
  expect(document.activeElement).toBe(titulo);
});

test("no Android, a tecla que some depois do prompt leva o foco ao título da tela pelo focar", async () => {
  const focar = vi.spyOn(foco, "focar");
  const usuario = userEvent.setup();
  render(<NaTela />);
  oferecer("dismissed");
  await usuario.click(screen.getByRole("button", { name: "INSTALAR O APP" }));
  expect(tecla()).toBeNull();
  const titulo = screen.getByRole("heading", { name: "SALA" });
  expect(focar).toHaveBeenLastCalledWith(titulo);
  expect(document.activeElement).toBe(titulo);
});

test("dentro do painel, a tecla que some leva o foco ao título do painel", async () => {
  const usuario = userEvent.setup();
  render(
    <div role="dialog">
      <h2 data-slot="sheet-title">Ana</h2>
      <TeclaInstalar />
    </div>,
  );
  oferecer("dismissed");
  await usuario.click(screen.getByRole("button", { name: "INSTALAR O APP" }));
  expect(tecla()).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Ana" }));
});

test("no iPhone, tocar de novo em INSTALAR O APP fecha os passos (aria-expanded)", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  const usuario = userEvent.setup();
  render(<TeclaInstalar />);
  const abrir = screen.getByRole("button", { name: "INSTALAR O APP" });
  await usuario.click(abrir);
  expect(abrir.getAttribute("aria-expanded")).toBe("true");
  await usuario.click(abrir);
  expect(abrir.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("heading", { name: "INSTALAR NO IPHONE" })).toBeNull();
  // fechar pela própria tecla não é recusar: ela continua lá
  expect(tecla()).not.toBeNull();
});
