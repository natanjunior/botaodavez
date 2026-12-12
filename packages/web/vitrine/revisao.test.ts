import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { abrirRevisao, CHAVE_LOCAL, type Marca, type Revisao } from "./revisao";

const OK: Marca = { v: "ok", nota: "", escolha: [] };
const AJUSTAR: Marca = { v: "adj", nota: "mais escuro", escolha: [] };

function dbFalso(inicial: Record<string, unknown> = {}) {
  const docs = new Map(Object.entries(inicial));
  const gravacoes: [string, unknown][] = [];
  return {
    docs,
    gravacoes,
    doc: (caminho: string) => ({
      set: async (dados: unknown) => {
        gravacoes.push([caminho, dados]);
        docs.set(caminho, dados);
      },
    }),
    collection: (nome: string) => ({
      get: async () => ({
        docs: [...docs]
          .filter(([caminho]) => caminho.startsWith(`${nome}/`))
          .map(([caminho, dados]) => ({
            id: caminho.slice(nome.length + 1),
            exists: true,
            data: () => Object.freeze(dados),
          })),
        metadata: { fromCache: false },
      }),
    }),
  };
}

function guardarLocal(marcas: Record<string, unknown>) {
  localStorage.setItem(CHAVE_LOCAL, JSON.stringify(marcas));
}
function lerLocal(): unknown {
  return JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "{}");
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete window.claude;
});

test("sem window.claude salva no navegador", async () => {
  guardarLocal({ leds: OK });
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith({ marcas: { leds: OK }, compartilhada: false });
  await revisao.salvar("botao", AJUSTAR);
  expect(lerLocal()).toEqual({ leds: OK, botao: AJUSTAR });
  await vi.advanceTimersByTimeAsync(20_000);
  expect(aoMudar).toHaveBeenCalledTimes(1);
});

test("com db salva em revisaoE1/<bloco>", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: {}, compartilhada: true });
  await revisao.salvar("botao", OK);
  expect(db.gravacoes).toEqual([["revisaoE1/botao", OK]]);
});

test("db que responde depois de 60 s recebe as marcas feitas na espera", async () => {
  const db = dbFalso({ "revisaoE1/botao": OK, "revisaoE1/leds": AJUSTAR });
  guardarLocal({ leds: OK, botao: OK });
  window.claude = { use: () => new Promise((resolver) => setTimeout(() => resolver(db), 65_000)) };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(30_000);
  await revisao.salvar("botao", AJUSTAR);
  expect(db.gravacoes).toEqual([]);

  await vi.advanceTimersByTimeAsync(40_000);
  expect(db.gravacoes).toEqual([["revisaoE1/botao", AJUSTAR]]);
  expect(aoMudar).toHaveBeenLastCalledWith({
    marcas: { botao: AJUSTAR, leds: AJUSTAR },
    compartilhada: true,
  });
});

test("marca antiga do navegador que o db não tem também sobe", async () => {
  const db = dbFalso();
  guardarLocal({ leds: AJUSTAR });
  window.claude = { use: async () => db };
  abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(db.gravacoes).toEqual([["revisaoE1/leds", AJUSTAR]]);
});

test("digitar a nota grava uma vez, depois da pausa", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  const pendentes = ["m", "ma", "mais"].map((nota) => revisao.salvar("leds", { ...OK, nota }));
  expect(db.gravacoes).toEqual([]);
  await vi.advanceTimersByTimeAsync(400);
  await Promise.all(pendentes);
  expect(db.gravacoes).toEqual([["revisaoE1/leds", { ...OK, nota: "mais" }]]);
});

test("recusa do db chega em quem salvou e a marca fica no navegador", async () => {
  const db = {
    ...dbFalso(),
    doc: () => ({ set: () => Promise.reject(new Error("sem permissão")) }),
  };
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  await expect(revisao.salvar("leds", OK)).rejects.toThrow("sem permissão");
  expect(lerLocal()).toEqual({ leds: OK });
});

test("localStorage bloqueado não quebra a abertura e avisa ao salvar", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("bloqueado");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("bloqueado");
  });
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  expect(aoMudar).toHaveBeenCalledWith({ marcas: {}, compartilhada: false });
  await expect(revisao.salvar("leds", OK)).rejects.toThrow();
});

test("dado fora do formato é ignorado", async () => {
  guardarLocal({ leds: { v: "<b>" }, chave: OK });
  const db = dbFalso({ "revisaoE1/botao": { v: "ok", nota: 3, escolha: [] } });
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: { chave: OK }, compartilhada: true });
});

test("depois de fechar não avisa mais", async () => {
  window.claude = { use: async () => dbFalso() };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar).fechar();
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenCalledTimes(1);
});
