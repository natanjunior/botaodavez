import { globSync, readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { focar, instalarModalidade } from "./foco";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
  document.documentElement.removeAttribute("data-modalidade");
});

test("focar passa preventScroll e focusVisible false", () => {
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  const botao = document.createElement("button");
  document.body.append(botao);
  focar(botao);
  expect(foco).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
  expect(document.activeElement).toBe(botao);
});

test("focar pede focusVisible true com modalidade teclado", () => {
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  document.documentElement.dataset.modalidade = "teclado";
  const botao = document.createElement("button");
  document.body.append(botao);
  focar(botao);
  expect(foco).toHaveBeenCalledWith({ preventScroll: true, focusVisible: true });
  document.documentElement.dataset.modalidade = "ponteiro";
  focar(botao);
  expect(foco).toHaveBeenLastCalledWith({ preventScroll: true, focusVisible: false });
});

test("focar ignora null e elemento fora do documento", () => {
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  focar(null);
  focar(undefined);
  focar(document.createElement("button"));
  expect(foco).not.toHaveBeenCalled();
});

test("Tab põe teclado e pointerdown põe ponteiro no html", () => {
  const desinstalar = instalarModalidade(document);
  const html = document.documentElement;
  expect(html.dataset.modalidade).toBe("ponteiro");
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
  expect(html.dataset.modalidade).toBe("teclado");
  document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(html.dataset.modalidade).toBe("ponteiro");
  for (const key of ["ArrowDown", "Enter", " ", "Escape", "Home", "End", "PageUp", "PageDown"]) {
    document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    expect(html.dataset.modalidade, key).toBe("teclado");
  }
  desinstalar();
  document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(html.dataset.modalidade).toBe("teclado");
});

test("letra comum não muda a modalidade", () => {
  const desinstalar = instalarModalidade(document);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
  expect(document.documentElement.dataset.modalidade).toBe("ponteiro");
  desinstalar();
});

test("nenhum .focus( fora do foco.ts em jogador, organizador, componentes, aparelho e conexao", () => {
  // o `cwd` dos testes é o pacote web (como no `ui.test.ts`); o `.focus(` do próprio `focar` fica
  const arquivos = globSync("src/{jogador,organizador,componentes,aparelho,conexao}/**/*.{ts,tsx}")
    .map((caminho) => caminho.replaceAll("\\", "/"))
    .filter((caminho) => !caminho.includes(".test.") && caminho !== "src/componentes/foco.ts");
  expect(arquivos.length).toBeGreaterThan(50);
  const achados = arquivos.flatMap((caminho) =>
    readFileSync(caminho, "utf8")
      .split("\n")
      .map((linha, i) => [linha, i + 1] as const)
      .filter(([linha]) => linha.includes(".focus("))
      .map(([linha, numero]) => `${caminho}:${numero} ${linha.trim()}`),
  );
  expect(achados).toEqual([]);
});
