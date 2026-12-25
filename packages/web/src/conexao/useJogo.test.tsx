import type { Ola, Retrato } from "@bdv/domain";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { __zerarVersao, definirRegistro } from "../aparelho/versao.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import type { MetaMensagem } from "./conexao.ts";
import { useJogo } from "./useJogo.ts";

const OLA: Ola = { tipo: "ola", papel: "jogador", token: "a".repeat(22) };

beforeEach(() => {
  WebSocketFalso.instancias = [];
});

afterEach(() => {
  vi.useRealTimers();
  __zerarVersao();
  Reflect.deleteProperty(document, "visibilityState");
});

test("expõe o último retrato e a última recusa", async () => {
  const { result, unmount } = renderHook(() =>
    useJogo({
      codigo: "K7M4Q",
      ola: () => OLA,
      urlServidor: "http://localhost:8787",
      WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    }),
  );
  expect(result.current.retrato).toBeNull();
  expect(result.current.estado).toBe("conectando");
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const ws = WebSocketFalso.ultima();

  act(() => ws.abrir());
  expect(result.current.estado).toBe("aberta");
  expect(result.current.fechamento).toBeNull();

  const entrar = { tipo: "entrar", codigo: "K7M4Q", nomeJogo: "Festa" } as const;
  const naoExiste = { tipo: "naoExiste" } as const;
  act(() => {
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: entrar });
    ws.receber({ tipo: "retrato", carga: "A", versao: 2, gravacao: "ok", retrato: naoExiste });
    ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } });
    ws.receber({ tipo: "recusa", recusa: { codigo: "jogoEncerrado" } });
    ws.receber({ tipo: "batida" });
  });
  expect(result.current.retrato).toEqual(naoExiste);
  expect(result.current.ultimaRecusa).toEqual({ codigo: "jogoEncerrado", n: 2 });

  expect(result.current.enviar({ tipo: "sair" })).toBe(true);
  expect(ws.enviadas.at(-1)).toBe(JSON.stringify({ tipo: "sair" }));

  act(() => ws.fecharDoServidor(4410));
  expect(result.current.estado).toBe("fechada");
  expect(result.current.fechamento).toBe(4410);
  expect(result.current.retrato).toEqual(naoExiste);

  unmount();
});

const ENTRAR: Retrato = { tipo: "entrar", codigo: "K7M4Q", nomeJogo: "Festa" };

function montarHook(aoRetrato?: (r: Retrato, meta: MetaMensagem) => void) {
  return renderHook(() =>
    useJogo({
      codigo: "K7M4Q",
      ola: () => OLA,
      urlServidor: "http://localhost:8787",
      WebSocket: WebSocketFalso as unknown as typeof WebSocket,
      ...(aoRetrato === undefined ? {} : { aoRetrato }),
    }),
  );
}

async function abrirSocket(quantas: number) {
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(quantas));
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  return ws;
}

test("expõe conexaoN junto do retrato", async () => {
  const { result, unmount } = montarHook();
  expect(result.current.conexaoN).toBe(0);
  const ws = await abrirSocket(1);
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  expect(result.current.retrato).toEqual(ENTRAR);
  const primeira = result.current.conexaoN;
  expect(primeira).toBeGreaterThan(0);

  act(() => ws.fecharDoServidor(1011));
  const segundo = await abrirSocket(2);
  // ainda o retrato da primeira conexão, até chegar um da segunda
  expect(result.current.conexaoN).toBe(primeira);
  act(() =>
    segundo.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  expect(result.current.conexaoN).toBe(primeira + 1);
  unmount();
});

test("recusa e erro vêm contados, mesmo repetidos", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } }));
  expect(result.current.ultimaRecusa).toEqual({ codigo: "nomeEmUso", n: 1 });
  act(() => ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } }));
  expect(result.current.ultimaRecusa).toEqual({ codigo: "nomeEmUso", n: 2 });

  expect(result.current.ultimoErro).toBeNull();
  act(() => ws.receber({ tipo: "erro", erro: "limite", esperarMs: 3000 }));
  expect(result.current.ultimoErro?.erro).toBe("limite");
  expect(result.current.ultimoErro).toEqual({ erro: "limite", esperarMs: 3000, n: 1 });
  act(() => ws.receber({ tipo: "erro", erro: "limite" }));
  expect(result.current.ultimoErro).toEqual({ erro: "limite", n: 2 });
  unmount();
});

test("o n da recusa não volta a 1 depois de reabrir", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => {
    ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } });
    ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } });
  });
  act(() => result.current.reabrir());
  expect(result.current.ultimaRecusa).toBeNull();
  const nova = await abrirSocket(2);
  act(() => nova.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } }));
  expect(result.current.ultimaRecusa).toEqual({ codigo: "nomeEmUso", n: 3 });
  unmount();
});

test("aoRetrato roda antes do render com o retrato", async () => {
  const vistos: (Retrato | null)[] = [];
  const metas: MetaMensagem[] = [];
  const aoRetrato = vi.fn((_r: Retrato, meta: MetaMensagem) => {
    vistos.push(result.current.retrato);
    metas.push(meta);
  });
  const { result, unmount } = montarHook(aoRetrato);
  const ws = await abrirSocket(1);
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  expect(aoRetrato).toHaveBeenCalledWith(
    ENTRAR,
    expect.objectContaining({ conexao: result.current.conexaoN }),
  );
  expect(result.current.conexaoN).toBeGreaterThan(0);
  expect(vistos).toEqual([null]);
  expect(metas[0]?.chegada).toBeGreaterThan(0);
  expect(result.current.retrato).toEqual(ENTRAR);
  unmount();
});

test("reabrir abre uma conexão nova", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  act(() => result.current.reabrir());
  expect(ws.readyState).toBe(WebSocketFalso.CLOSED);
  expect(result.current.retrato).toBeNull();
  expect(result.current.conexaoN).toBe(0);
  expect(result.current.estado).toBe("conectando");
  const nova = await abrirSocket(2);
  expect(nova).not.toBe(ws);
  expect(result.current.estado).toBe("aberta");
  unmount();
});

test("depois de reabrir, o conexaoN do primeiro retrato é maior que o anterior", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  const anterior = result.current.conexaoN;
  expect(anterior).toBeGreaterThan(0);
  act(() => result.current.reabrir());
  const nova = await abrirSocket(2);
  act(() =>
    nova.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  expect(result.current.conexaoN).toBeGreaterThan(anterior);
  unmount();
});

test("cada conexão criada continua a contagem da página", async () => {
  const um = montarHook();
  const ws1 = await abrirSocket(1);
  act(() =>
    ws1.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  const anterior = um.result.current.conexaoN;
  um.unmount();
  const dois = montarHook();
  const ws2 = await abrirSocket(2);
  act(() =>
    ws2.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: ENTRAR }),
  );
  expect(dois.result.current.conexaoN).toBeGreaterThan(anterior);
  dois.unmount();
});

test("suspender e retomar passam para a conexão", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => result.current.suspender());
  expect(ws.readyState).toBe(WebSocketFalso.CLOSED);
  expect(result.current.estado).toBe("reconectando");
  act(() => result.current.retomar());
  await abrirSocket(2);
  expect(result.current.estado).toBe("aberta");
  unmount();
});

test("expõe a gravacao do último retrato", async () => {
  const { result, unmount } = montarHook();
  expect(result.current.gravacao).toBeNull();
  const ws = await abrirSocket(1);
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: "atrasada", retrato: ENTRAR }),
  );
  expect(result.current.gravacao).toBe("atrasada");
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 2, gravacao: "ok", retrato: ENTRAR }),
  );
  expect(result.current.gravacao).toBe("ok");
  act(() => result.current.reabrir());
  expect(result.current.gravacao).toBeNull();
  unmount();
});

test("aoMudarEstado é chamado a cada fechamento, mesmo de código igual", async () => {
  const aoMudarEstado = vi.fn();
  const { unmount } = renderHook(() =>
    useJogo({
      codigo: "K7M4Q",
      ola: () => OLA,
      aoMudarEstado,
      urlServidor: "http://localhost:8787",
      WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    }),
  );
  const ws = await abrirSocket(1);
  act(() => ws.fecharDoServidor(4401));
  const segundo = await abrirSocket(2);
  act(() => segundo.fecharDoServidor(4401));
  const fechamentos = aoMudarEstado.mock.calls.filter(([, codigo]) => codigo === 4401);
  expect(fechamentos).toHaveLength(2);
  expect(aoMudarEstado).toHaveBeenCalledWith("aberta", null);
  unmount();
});

const DESCONHECIDO = {
  tipo: "retrato",
  carga: "A",
  versao: 1,
  gravacao: null,
  retrato: { tipo: "sorteio" },
} as const;

function definirVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
}

/** Espera real curta: menos que os 500 ms da espera do `partysocket` depois de uma queda. */
async function esperarUmPouco(ms = 100) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

test("precisaAtualizar liga no tipo desconhecido e desliga com um retrato conhecido", async () => {
  const { result, unmount } = montarHook();
  expect(result.current.precisaAtualizar).toBe(false);
  const ws = await abrirSocket(1);
  act(() => ws.receber(DESCONHECIDO));
  expect(result.current.precisaAtualizar).toBe(true);
  expect(result.current.retrato).toBeNull();
  act(() =>
    ws.receber({ tipo: "retrato", carga: "A", versao: 2, gravacao: null, retrato: ENTRAR }),
  );
  expect(result.current.precisaAtualizar).toBe(false);
  act(() => ws.receber({ ...DESCONHECIDO, versao: 3 }));
  expect(result.current.precisaAtualizar).toBe(true);
  act(() => result.current.reabrir());
  expect(result.current.precisaAtualizar).toBe(false);
  unmount();
});

test("o evento online chama tentarAgora", async () => {
  definirVisibilidade("visible");
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.estado).toBe("reconectando");
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  await esperarUmPouco();
  expect(WebSocketFalso.instancias).toHaveLength(2);
  unmount();
});

test("o evento online com a página oculta não chama tentarAgora", async () => {
  definirVisibilidade("hidden");
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.estado).toBe("reconectando");
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  await esperarUmPouco();
  expect(WebSocketFalso.instancias).toHaveLength(1);
  unmount();
});

test("tentarAgora repassa o retorno da conexão", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  expect(result.current.tentarAgora()).toBe(false);
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.tentarAgora()).toBe(true);
  unmount();
});

test("mudancas sobe mesmo com o mesmo estado e o mesmo código", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => ws.fecharDoServidor(1006));
  const depoisDaPrimeira = result.current.mudancas;
  expect(result.current.estado).toBe("reconectando");
  expect(result.current.fechamento).toBe(1006);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(2));
  // a tentativa nova cai antes de abrir: mesmo estado, mesmo código
  act(() => WebSocketFalso.ultima().fecharDoServidor(1006));
  expect(result.current.estado).toBe("reconectando");
  expect(result.current.fechamento).toBe(1006);
  expect(result.current.mudancas).toBe(depoisDaPrimeira + 1);
  unmount();
});

test("esperaLimiteAte acompanha a espera do 4429", async () => {
  const { result, unmount } = montarHook();
  const ws = await abrirSocket(1);
  expect(result.current.esperaLimiteAte).toBeNull();
  act(() => ws.receber({ tipo: "erro", erro: "limite", esperarMs: 30_000 }));
  const antes = Date.now();
  act(() => ws.fecharDoServidor(4429));
  expect(result.current.esperaLimiteAte).toBeGreaterThanOrEqual(antes + 30_000);
  unmount();
});

test("inicioSemRetrato recomeça no reabrir", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_000_000);
  const { result, unmount } = montarHook();
  await abrirSocket(1);
  expect(result.current.inicioSemRetrato).toBe(1_000_000);
  vi.setSystemTime(1_050_000);
  act(() => result.current.reabrir());
  expect(result.current.inicioSemRetrato).toBe(1_050_000);
  unmount();
});

test("tipo desconhecido pede verificação ao SW no máximo uma vez por minuto", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(1_000_000);
  const update = vi.fn(() => Promise.resolve());
  definirRegistro({ update } as unknown as ServiceWorkerRegistration);
  const { unmount } = montarHook();
  const ws = await abrirSocket(1);
  act(() => ws.receber(DESCONHECIDO));
  vi.setSystemTime(1_015_000);
  act(() => ws.receber({ ...DESCONHECIDO, versao: 2 }));
  vi.setSystemTime(1_030_000);
  act(() => ws.receber({ ...DESCONHECIDO, versao: 3 }));
  expect(update).toHaveBeenCalledTimes(1);
  vi.setSystemTime(1_061_000);
  act(() => ws.receber({ ...DESCONHECIDO, versao: 4 }));
  expect(update).toHaveBeenCalledTimes(2);
  unmount();
});
