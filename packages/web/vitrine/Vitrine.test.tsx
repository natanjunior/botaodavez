import { act, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CHAVE_LOCAL } from "./revisao";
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
/** Só na primeira revisão: procurar por papel na página toda leva segundos no jsdom. */
function revisao() {
  const primeira = document.querySelector<HTMLElement>(".vt-revisao");
  if (!primeira) throw new Error("sem revisão");
  return within(primeira);
}
const primeiro = (nome: string) => revisao().getByRole("button", { name: nome });
const escrever = (texto: string) =>
  fireEvent.change(revisao().getByLabelText("Comentário"), { target: { value: texto } });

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

test("as três comparações abrem a página, e cada uma guarda uma escolha só", () => {
  render(<Vitrine />);
  const secoes = [...document.querySelectorAll<HTMLElement>("main > section")];
  expect(secoes.slice(0, 3).map(({ id }) => id)).toEqual(["botao", "bege", "rotulo"]);
  for (const [secao, primeira, segunda, valor] of [
    ["botao", "Escolher A", "Escolher C", "C"],
    ["bege", "Escolher claro", "Escolher amarelado", "amarelado"],
    ["rotulo", "Escolher fora", "Escolher dentro", "dentro"],
  ] as const) {
    const teclas = [...document.querySelectorAll(`#${secao} .bloco-topo button`)];
    const tecla = (nome: string) => {
      const achada = teclas.find((el) => el.textContent === nome);
      if (!achada) throw new Error(`sem ${nome}`);
      return achada;
    };
    fireEvent.click(tecla(primeira));
    fireEvent.click(tecla(segunda));
    expect(tecla(primeira).getAttribute("aria-pressed")).toBe("false");
    expect(tecla(segunda).getAttribute("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "{}")[secao].escolha).toEqual([valor]);
  }
});

test("botão parado fica fora do Tab, mas não do leitor de tela", () => {
  render(<Vitrine />);
  const todos = [...document.querySelectorAll<HTMLElement>(".botao-rodada")];
  const jogaveis = todos.filter((el) => el.closest("[data-jogavel]"));
  expect(jogaveis.map((el) => el.tabIndex)).toEqual([0, 0, 0, 0]);
  const parados = todos.filter((el) => !jogaveis.includes(el));
  // Oito estados em cada letra e os dois exemplos de encaixe.
  expect(parados).toHaveLength(34);
  expect(new Set(parados.map((el) => el.tabIndex))).toEqual(new Set([-1]));
  expect(parados.filter((el) => el.closest("[hidden], [inert], [aria-hidden='true']"))).toEqual([]);
});

test("os encaixes dizem que não são telas, e os dois do futuro dizem que são ideia", () => {
  render(<Vitrine />);
  const encaixes = document.getElementById("encaixes") ?? document.body;
  expect(encaixes.querySelector("h2")?.textContent).toBe("Exemplos de encaixe");
  expect(encaixes.textContent).toContain("Não são telas: mostram que as peças combinam.");
  expect(within(encaixes).getAllByText(/^Ideia para o futuro/)).toHaveLength(2);
});
