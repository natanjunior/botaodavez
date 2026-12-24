import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { abrirRevisao, CHAVE_LOCAL, CHAVE_PENDENTES, type Marca, type Revisao } from "./revisao";

const OK: Marca = { v: "ok", nota: "" };
const AJUSTAR: Marca = { v: "adj", nota: "mais escuro" };

const AJUSTAR_NOTA: Marca = { v: "ok", nota: "mais escuro" };

function dbFalso(inicial: Record<string, unknown> = {}) {
  const docs = new Map(Object.entries(inicial));
  const gravacoes: [string, unknown][] = [];
  const recusar = new Set<string>();
  const db = {
    docs,
    gravacoes,
    recusar,
    demora: 0,
    doc: (caminho: string) => ({
      set: async (dados: unknown) => {
        if (db.demora > 0) await new Promise((seguir) => setTimeout(seguir, db.demora));
        if (recusar.has(caminho)) throw new Error("recusado");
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
  return db;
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

test("com db salva em revisaoE1v2/<bloco>", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: {}, compartilhada: true });
  await revisao.salvar("botao", OK);
  expect(db.gravacoes).toEqual([["revisaoE1v2/botao", OK]]);
});

test("db que responde depois de 60 s recebe as marcas feitas na espera", async () => {
  const db = dbFalso({ "revisaoE1v2/botao": OK, "revisaoE1v2/leds": AJUSTAR });
  guardarLocal({ leds: OK, botao: OK });
  window.claude = { use: () => new Promise((resolver) => setTimeout(() => resolver(db), 65_000)) };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(30_000);
  await revisao.salvar("botao", AJUSTAR);
  expect(db.gravacoes).toEqual([]);

  await vi.advanceTimersByTimeAsync(40_000);
  expect(db.gravacoes).toEqual([["revisaoE1v2/botao", AJUSTAR]]);
  expect(aoMudar).toHaveBeenLastCalledWith({
    marcas: { botao: AJUSTAR, leds: AJUSTAR },
    compartilhada: true,
  });
});

test("marca antiga já salva que sumiu do db não volta", async () => {
  const db = dbFalso();
  guardarLocal({ leds: AJUSTAR });
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(db.gravacoes).toEqual([]);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: {}, compartilhada: true });
});

test("digitar devagar grava uma vez só, 400 ms depois da última letra", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  const texto = "mais claro";
  const pendentes: Promise<void>[] = [];
  for (let fim = 1; fim <= texto.length; fim++) {
    pendentes.push(revisao.salvar("leds", { ...OK, v: "", nota: texto.slice(0, fim) }));
    await vi.advanceTimersByTimeAsync(150);
  }
  expect(db.gravacoes).toEqual([]);
  await vi.advanceTimersByTimeAsync(249);
  expect(db.gravacoes).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  await Promise.all(pendentes);
  expect(db.gravacoes).toEqual([["revisaoE1v2/leds", { ...OK, v: "", nota: texto }]]);
});

test("aprovar no meio da digitação grava tudo na hora, uma vez", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  const nota = revisao.salvar("leds", { v: "", nota: "bom" });
  const marca = revisao.salvar("leds", { v: "ok", nota: "bom" });
  await vi.advanceTimersByTimeAsync(0);
  const esperado = [["revisaoE1v2/leds", { v: "ok", nota: "bom" }]];
  expect(db.gravacoes).toEqual(esperado);
  await Promise.all([nota, marca]);
  await vi.advanceTimersByTimeAsync(1000);
  expect(db.gravacoes).toEqual(esperado);
});

test("fechar durante a pausa não perde a nota: ela sobe na próxima visita", async () => {
  const db = dbFalso({ "revisaoE1v2/leds": OK });
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  revisao.salvar("leds", AJUSTAR_NOTA).catch(() => {});
  await vi.advanceTimersByTimeAsync(100);
  revisao.fechar();
  await vi.advanceTimersByTimeAsync(1000);

  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(db.docs.get("revisaoE1v2/leds")).toEqual(AJUSTAR_NOTA);
  expect(aoMudar).toHaveBeenLastCalledWith({
    marcas: { leds: AJUSTAR_NOTA },
    compartilhada: true,
  });
});

test("marca feita na espera do db, com a página fechada antes, sobe na próxima visita", async () => {
  const db = dbFalso({ "revisaoE1v2/botao": OK });
  window.claude = { use: () => new Promise(() => {}) };
  const primeira = abrirRevisao(() => {});
  await primeira.salvar("botao", AJUSTAR);
  await primeira.salvar("leds", OK);
  primeira.fechar();

  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const segunda = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({
    marcas: { botao: AJUSTAR, leds: OK },
    compartilhada: true,
  });
  expect(db.gravacoes).toEqual([
    ["revisaoE1v2/botao", AJUSTAR],
    ["revisaoE1v2/leds", OK],
  ]);
  segunda.fechar();

  // Já subiu: deixou de ser pendente, e agora quem vale é o db.
  db.docs.set("revisaoE1v2/botao", OK);
  db.docs.delete("revisaoE1v2/leds");
  abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: { botao: OK }, compartilhada: true });
  expect(db.gravacoes).toHaveLength(2);
});

test("gravação que falhou sobe na próxima visita", async () => {
  const db = dbFalso({ "revisaoE1v2/leds": OK });
  window.claude = { use: async () => db };
  const primeira = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  db.recusar.add("revisaoE1v2/leds");
  await expect(primeira.salvar("leds", { ...OK, v: "adj" })).rejects.toThrow("recusado");
  primeira.fechar();

  db.recusar.clear();
  abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(db.docs.get("revisaoE1v2/leds")).toEqual({ ...OK, v: "adj" });
});

test("falha ao subir na conexão avisa, continua conectado e tenta de novo ao salvar", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  db.recusar.add("revisaoE1v2/botao");
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const aoFalhar = vi.fn<() => void>();
  const revisao = abrirRevisao(aoMudar, aoFalhar);
  await revisao.salvar("botao", AJUSTAR);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: { botao: AJUSTAR }, compartilhada: true });
  expect(aoFalhar).toHaveBeenCalledTimes(1);

  // Enquanto houver algo sem salvar, nenhum salvamento diz que deu certo.
  await expect(revisao.salvar("leds", OK)).rejects.toThrow();
  expect(db.docs.get("revisaoE1v2/leds")).toEqual(OK);

  db.recusar.clear();
  await revisao.salvar("chave", OK);
  expect(db.docs.get("revisaoE1v2/botao")).toEqual(AJUSTAR);
});

test("valor novo durante uma gravação continua pendente até subir", async () => {
  const db = dbFalso();
  window.claude = { use: async () => db };
  const revisao = abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  db.demora = 1000;
  const primeira = revisao.salvar("leds", OK);
  await vi.advanceTimersByTimeAsync(500);
  revisao.salvar("leds", { ...OK, nota: "x" }).catch(() => {});
  await vi.advanceTimersByTimeAsync(0);
  // A primeira termina antes de a nota subir; fechar aqui não pode perder a nota.
  db.demora = 0;
  await vi.advanceTimersByTimeAsync(300);
  revisao.fechar();
  await vi.advanceTimersByTimeAsync(500);
  await primeira;
  abrirRevisao(() => {});
  await vi.advanceTimersByTimeAsync(0);
  expect(db.docs.get("revisaoE1v2/leds")).toEqual({ ...OK, nota: "x" });
});

test("falha de leitura não grava nada e deixa salvando só no navegador", async () => {
  const db = { ...dbFalso(), collection: () => ({ get: () => Promise.reject(new Error("rede")) }) };
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  const revisao = abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  await revisao.salvar("leds", OK);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: {}, compartilhada: false });
  expect(db.gravacoes).toEqual([]);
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
  localStorage.setItem(CHAVE_PENDENTES, '{"x":1}');
  const db = dbFalso({ "revisaoE1v2/botao": { v: "ok", nota: 3 } });
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar);
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({ marcas: {}, compartilhada: true });
});

test("marca salva com a escolha de uma comparação continua valendo, sem a escolha", async () => {
  guardarLocal({ botao: { v: "ok", nota: "", escolha: ["D"] } });
  const db = dbFalso({ "revisaoE1v2/rotulo": { v: "ok", nota: "fora", escolha: ["fora"] } });
  window.claude = { use: async () => db };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar);
  expect(aoMudar).toHaveBeenNthCalledWith(1, { marcas: { botao: OK }, compartilhada: false });
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenLastCalledWith({
    marcas: { rotulo: { v: "ok", nota: "fora" } },
    compartilhada: true,
  });
});

test("depois de fechar não avisa mais", async () => {
  window.claude = { use: async () => dbFalso() };
  const aoMudar = vi.fn<(r: Revisao) => void>();
  abrirRevisao(aoMudar).fechar();
  await vi.advanceTimersByTimeAsync(0);
  expect(aoMudar).toHaveBeenCalledTimes(1);
});
