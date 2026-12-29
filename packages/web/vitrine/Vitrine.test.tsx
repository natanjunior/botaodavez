import { act, fireEvent, render, within } from "@testing-library/react";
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

test("botão parado fica fora do Tab, mas não do leitor de tela", () => {
  render(<Vitrine />);
  const todos = [...document.querySelectorAll<HTMLElement>(".botao-rodada")];
  const jogaveis = todos.filter((el) => el.closest("[data-jogavel]"));
  expect(jogaveis.map((el) => el.tabIndex)).toEqual([0]);
  const parados = todos.filter((el) => !jogaveis.includes(el));
  // Os oito estados, os três apagados e os dois exemplos de encaixe.
  expect(parados).toHaveLength(13);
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

test("CEN-30 · tempo só para quem tem posição, sem sinal e sem repetir", () => {
  render(<Vitrine />);
  const prova = document.querySelector('[data-amostra="prova"]') ?? document.body;
  const comValor = [...document.querySelectorAll(".display-item")].filter((item) =>
    item.querySelector(".lista-valor"),
  );
  expect(comValor.length).toBeGreaterThan(10);
  for (const item of comValor) {
    expect(item.querySelector(".lista-posicao"), item.textContent ?? "").not.toBeNull();
    expect(item.querySelector(".sinal"), item.textContent ?? "").toBeNull();
  }
  const tempos = [...prova.querySelectorAll(".lista-valor .sr-only")].map((el) => el.textContent);
  expect(tempos.length).toBeGreaterThan(5);
  expect(new Set(tempos).size).toBe(tempos.length);
  // O caso difícil continua provado: 20 letras largas com tempo.
  const largo = prova.querySelector(`.lista-nome[title="${"W".repeat(20)}"]`);
  expect(largo?.parentElement?.querySelector(".lista-valor")).not.toBeNull();
});

test("a seção base mostra cada componente de base nos dois corpos", () => {
  render(<Vitrine />);
  const base = document.getElementById("base");
  if (!base) throw new Error("sem a seção base");
  const corpos = [...base.querySelectorAll<HTMLElement>(".vt-corpo")];
  expect(corpos.map((corpo) => corpo.dataset.corpo)).toEqual(["bege", "chumbo"]);
  for (const corpo of corpos) {
    const dentro = within(corpo);
    expect(dentro.getByRole("button", { name: "ABRIR PELA DIREITA" })).toBeTruthy();
    expect(dentro.getByRole("button", { name: "ABRIR PELA ESQUERDA" })).toBeTruthy();
    const chaves = dentro.getAllByRole("switch");
    expect(chaves.map((chave) => chave.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(dentro.getByRole("button", { name: "DICA" })).toBeTruthy();
    expect(dentro.getByRole("button", { name: "MENU" })).toBeTruthy();
    expect(corpo.querySelector('[data-slot="separator"]')).not.toBeNull();
    expect(corpo.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
    expect(dentro.getByLabelText("Nome do jogo")).toBeTruthy();
    // a sidebar: cabeçalho, três jogos (um atual) e rodapé, e nenhum main a mais
    const itens = corpo.querySelectorAll('[data-slot="sidebar-menu-button"]');
    expect(itens).toHaveLength(3);
    expect(corpo.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(corpo.querySelector('[data-slot="sidebar-header"]')).not.toBeNull();
    expect(corpo.querySelector('[data-slot="sidebar-footer"]')).not.toBeNull();
  }
  expect(document.querySelectorAll("main")).toHaveLength(1);
});

test("Pontos aparece uma vez, no topo da coluna, e o leitor de tela o ouve em cada linha", () => {
  render(<Vitrine />);
  const lista = document.querySelector('#montagem ul[aria-label="Pontos"]');
  const bloco = lista?.closest(".bloco");
  if (!lista || !bloco) throw new Error("sem a lista de pontos");
  const visiveis = bloco.cloneNode(true) as HTMLElement;
  for (const oculto of visiveis.querySelectorAll(".sr-only")) oculto.remove();
  expect(visiveis.textContent?.match(/pontos/gi)).toHaveLength(1);
  expect(bloco.querySelector(".acoes-colunas")?.textContent).toBe("Pontos");
  const lidos = [...lista.querySelectorAll("[aria-live]")].map((el) => el.textContent);
  expect(lidos).toEqual(["Ana, Pontos: 7", "Vó Maria, Pontos: 12"]);
});
