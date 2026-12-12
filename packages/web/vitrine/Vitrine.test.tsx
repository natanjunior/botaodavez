import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Vitrine } from "./Vitrine";

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.claude;
});

const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const situacao = () => document.querySelector(".vt-situacao [role=status]")?.textContent;
const primeiro = (nome: string) => {
  const [botao] = screen.getAllByRole("button", { name: nome });
  if (!botao) throw new Error(`sem botão ${nome}`);
  return botao;
};
function escrever(texto: string) {
  const [nota] = screen.getAllByLabelText("Comentário");
  if (!nota) throw new Error("sem comentário");
  fireEvent.change(nota, { target: { value: texto } });
}

test("no celular montado, cada papel fica num módulo próprio", () => {
  const { container } = render(<Vitrine />);
  const rack = container.querySelector(".vt-celular");
  const titulos = [...(rack?.querySelectorAll(":scope > .modulo") ?? [])].map(
    (modulo) => modulo.querySelector(".modulo-titulo")?.textContent,
  );
  expect(titulos).toEqual(["Tempo", "Rodada", "Rivais", "Você"]);
  expect(rack?.querySelectorAll(".modulo .modulo")).toHaveLength(0);
});

/** db vazio em que o teste decide como cada gravação termina. */
function ligarDb(gravar: () => Promise<void>) {
  window.claude = {
    use: async () => ({
      doc: () => ({ set: gravar }),
      collection: () => ({ get: async () => ({ docs: [], metadata: { fromCache: false } }) }),
    }),
  };
}

test("com o navegador bloqueado, o aviso dos 10 s não esconde que não salvou", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("bloqueado");
  });
  window.claude = { use: () => new Promise(() => {}) };
  render(<Vitrine />);
  expect(situacao()).toBe("Conectando…");
  fireEvent.click(primeiro("Aprovo"));
  await passar(0);
  expect(situacao()).toContain("Não consegui salvar");
  await passar(11_000);
  expect(situacao()).toContain("Não consegui salvar");
});

test("sem resposta em 10 s avisa que salva só neste navegador", async () => {
  window.claude = { use: () => new Promise(() => {}) };
  render(<Vitrine />);
  await passar(10_000);
  expect(situacao()).toBe("Salvando só neste navegador.");
});

test("não diz que salvou enquanto há texto mais novo sem salvar", async () => {
  ligarDb(() => new Promise((seguir) => setTimeout(seguir, 300)));
  render(<Vitrine />);
  await passar(0);
  fireEvent.click(primeiro("Aprovo"));
  await passar(100);
  escrever("maior");
  await passar(250);
  expect(situacao()).toBe("Salvando…");
  await passar(1000);
  expect(situacao()).toBe("Revisão salva.");
});

test("falha ao subir na conexão aparece na tela", async () => {
  ligarDb(() => Promise.reject(new Error("recusado")));
  render(<Vitrine />);
  fireEvent.click(primeiro("Aprovo"));
  await passar(0);
  expect(situacao()).toContain("não foi salva");
});
