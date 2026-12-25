import { criarJogo, type MensagemServidor, projetar, type Retrato } from "@bdv/domain";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { esquecerMemorias } from "../jogador/memoriaDaPagina.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { RECUSA_GENERICA, SEM_CONEXAO } from "./textos.ts";
import { useConexaoDaMesa } from "./useConexaoDaMesa.ts";

type SessaoDaMesa = Pick<Sessao, "jwt" | "renovar" | "sair" | "estado">;

const COM: EstadoSessao = { tipo: "com", email: "o@x.com" };

/** O `jwt` devolve o atual; `renovar` troca por `jwt-2` (ou devolve `null`, sem rede). */
function sessaoFalsa(
  p: { renovar?: () => Promise<string | null>; jwt?: () => Promise<string | null> } = {},
) {
  let atual = "jwt-1";
  const sessao = {
    jwt: vi.fn(p.jwt ?? (async () => atual)),
    renovar: vi.fn(
      p.renovar ??
        (async () => {
          atual = "jwt-2";
          return atual;
        }),
    ),
    sair: vi.fn(async () => {}),
    estado: vi.fn(() => COM),
  } satisfies SessaoDaMesa;
  return sessao;
}

const RETRATO: Retrato = projetar(criarJogo({ codigo: "K7M4Q", nome: "Natal" }), {
  tipo: "organizador",
});

let versao = 0;
function envelope(retrato: Retrato = RETRATO): MensagemServidor {
  versao += 1;
  return { tipo: "retrato", carga: "A", versao, gravacao: "ok", retrato };
}

/** Anda o relógio e deixa o `partysocket` criar o socket (e o `ola` assíncrono sair). */
async function passar(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function montar(sessao: SessaoDaMesa = sessaoFalsa()) {
  const hook = renderHook(() =>
    useConexaoDaMesa({
      codigo: "K7M4Q",
      sessao,
      urlServidor: "http://localhost:8787",
      WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    }),
  );
  await passar();
  return { ...hook, sessao };
}

/** Abre o socket mais novo e deixa o `ola` sair. */
async function abrir() {
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  await passar();
  return ws;
}

function receber(ws: WebSocketFalso, m: MensagemServidor | unknown) {
  act(() => ws.receber(m));
}

/** O servidor fecha e o cliente abre outro socket (a espera do `partysocket` é de até 1 s aqui). */
async function cairEReabrir(ws: WebSocketFalso, codigo: number) {
  const antes = WebSocketFalso.instancias.length;
  act(() => ws.fecharDoServidor(codigo));
  await passar(1500);
  expect(WebSocketFalso.instancias.length).toBeGreaterThan(antes);
  return abrir();
}

function jwtDoOla(ws: WebSocketFalso): string | undefined {
  const [primeira] = ws.enviadas;
  return primeira === undefined ? undefined : (JSON.parse(primeira) as { jwt?: string }).jwt;
}

beforeEach(() => {
  vi.useFakeTimers();
  WebSocketFalso.instancias = [];
  esquecerMemorias();
  versao = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

test("o ola da mesa sai com o jwt da sessão", async () => {
  const { unmount } = await montar();
  const ws = await abrir();
  expect(JSON.parse(ws.enviadas[0] ?? "")).toEqual({
    tipo: "ola",
    papel: "organizador",
    jwt: "jwt-1",
  });
  unmount();
});

test("4401 renova e reconecta com o jwt novo", async () => {
  const { sessao, unmount } = await montar();
  const ws = await abrir();
  const outro = await cairEReabrir(ws, 4401);
  expect(sessao.renovar).toHaveBeenCalledTimes(1);
  expect(jwtDoOla(outro)).toBe("jwt-2");
  expect(sessao.sair).not.toHaveBeenCalled();
  unmount();
});

test("4401 duas vezes sai da sessão", async () => {
  const { sessao, unmount } = await montar();
  const ws = await abrir();
  const outro = await cairEReabrir(ws, 4401);
  act(() => outro.fecharDoServidor(4401));
  await passar();
  expect(sessao.renovar).toHaveBeenCalledTimes(1);
  expect(sessao.sair).toHaveBeenCalledTimes(1);
  unmount();
});

test("4401, retrato, 4401 renova de novo (não sai)", async () => {
  const { sessao, unmount } = await montar();
  const ws = await abrir();
  const outro = await cairEReabrir(ws, 4401);
  receber(outro, envelope());
  act(() => outro.fecharDoServidor(4401));
  await passar();
  expect(sessao.renovar).toHaveBeenCalledTimes(2);
  expect(sessao.sair).not.toHaveBeenCalled();
  unmount();
});

test("4401 com renovar sem rede não sai", async () => {
  const sessao = sessaoFalsa({ renovar: async () => null });
  const { unmount } = await montar(sessao);
  const ws = await abrir();
  act(() => ws.fecharDoServidor(4401));
  await passar();
  expect(sessao.renovar).toHaveBeenCalledTimes(1);
  expect(sessao.estado()).toEqual(COM);
  expect(sessao.sair).not.toHaveBeenCalled();
  unmount();
});

test("olaDaMesa que falha na hora não abre outra conexão antes de 1 s", async () => {
  const sessao = sessaoFalsa({ jwt: () => Promise.reject(new Error("fora")) });
  const { unmount } = await montar(sessao);
  const ws = await abrir();
  await passar(999);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(ws.enviadas).toEqual([]);
  // passada a espera mínima do `olaDaMesa`, tenta de novo
  await passar(3000);
  expect(WebSocketFalso.instancias.length).toBeGreaterThan(1);
  unmount();
});

test("conectada só depois do primeiro retrato desta conexão", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  expect(result.current.jogo.estado).toBe("aberta");
  expect(result.current.conectada).toBe(false);
  receber(ws, envelope());
  expect(result.current.conectada).toBe(true);

  const antes = WebSocketFalso.instancias.length;
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.conectada).toBe(false);
  await passar(1500);
  expect(WebSocketFalso.instancias.length).toBeGreaterThan(antes);
  const outro = await abrir();
  expect(result.current.jogo.estado).toBe("aberta");
  expect(result.current.conectada).toBe(false);
  receber(outro, envelope());
  expect(result.current.conectada).toBe(true);
  unmount();
});

test("limite do ultimoErro vira Muitos pedidos seguidos", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  receber(ws, { tipo: "erro", erro: "limite", esperarMs: 1000 });
  expect(result.current.recusaGenerica).toBe("Muitos pedidos seguidos. Espera um pouco.");
  unmount();
});

test("interno vira o aviso genérico", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  receber(ws, { tipo: "erro", erro: "interno" });
  expect(result.current.recusaGenerica).toBe(RECUSA_GENERICA);
  unmount();
});

test("4400 é erroPrograma, 4404 naoExiste, 4410 apagado", async () => {
  for (const [codigo, situacao] of [
    [4400, "erroPrograma"],
    [4404, "naoExiste"],
    [4410, "apagado"],
  ] as const) {
    WebSocketFalso.instancias = [];
    const { result, unmount } = await montar();
    const ws = await abrir();
    receber(ws, envelope());
    act(() => ws.fecharDoServidor(codigo));
    expect(result.current.situacao).toBe(situacao);
    unmount();
  }
});

test("antes do primeiro retrato é conectando", async () => {
  const { result, unmount } = await montar();
  expect(result.current.situacao).toBe("conectando");
  const ws = await abrir();
  expect(result.current.situacao).toBe("conectando");
  receber(ws, envelope());
  expect(result.current.situacao).toBe("aberta");
  receber(ws, envelope({ tipo: "naoExiste" }));
  expect(result.current.situacao).toBe("naoExiste");
  unmount();
});

test("queda com retrato é reconectando", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.situacao).toBe("reconectando");
  unmount();
});

test("a mesa não suspende com a página oculta", async () => {
  const { unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  const visibilidade = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  try {
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await passar(100);
    expect(ws.readyState).toBe(WebSocketFalso.OPEN);
    expect(ws.fechadoCom).toBeUndefined();
    expect(WebSocketFalso.instancias).toHaveLength(1);
  } finally {
    visibilidade.mockRestore();
  }
  unmount();
});

test("recusa de toque duplo é silenciosa e semPermissao vira o aviso genérico", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  let enviou = false;
  act(() => {
    enviou = result.current.comandar({ tipo: "aceitar", participacaoId: "ana" });
  });
  expect(enviou).toBe(true);
  expect(ws.enviadas.at(-1)).toBe(JSON.stringify({ tipo: "aceitar", participacaoId: "ana" }));
  receber(ws, { tipo: "recusa", recusa: { codigo: "participacaoInexistente" } });
  expect(result.current.recusaGenerica).toBeNull();

  act(() => void result.current.comandar({ tipo: "parar" }));
  receber(ws, { tipo: "recusa", recusa: { codigo: "semPermissao" } });
  expect(result.current.recusaGenerica).toBe(RECUSA_GENERICA);
  unmount();
});

test("nomeInvalido do renomear vem contado, fora do aviso genérico", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  expect(result.current.nomeInvalido).toBeNull();
  act(() => void result.current.comandar({ tipo: "renomearJogo", nome: " " }));
  receber(ws, { tipo: "recusa", recusa: { codigo: "nomeInvalido" } });
  const primeira = result.current.nomeInvalido;
  expect(primeira).not.toBeNull();
  act(() => void result.current.comandar({ tipo: "renomearJogo", nome: " " }));
  receber(ws, { tipo: "recusa", recusa: { codigo: "nomeInvalido" } });
  expect(result.current.nomeInvalido).toBeGreaterThan(primeira ?? 0);
  expect(result.current.recusaGenerica).toBeNull();
  unmount();
});

test("recusa que chega sem comando desta mesa não vira aviso", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  receber(ws, { tipo: "recusa", recusa: { codigo: "semPermissao" } });
  expect(result.current.recusaGenerica).toBeNull();
  unmount();
});

test("comandar sem conexão avisa Sem conexão com o servidor", async () => {
  const { result, unmount } = await montar();
  await abrir();
  // aberto, mas sem o `ola` ter saído ainda não há como mandar: aqui, fechado de vez
  act(() => WebSocketFalso.ultima().fecharDoServidor(1006));
  let enviou = true;
  act(() => {
    enviou = result.current.comandar({ tipo: "parar" });
  });
  expect(enviou).toBe(false);
  expect(result.current.recusaGenerica).toBe(SEM_CONEXAO);
  unmount();
});

test("E5 T8 · 4401 com renovar nulo por rede não sai da sessão no 4401 seguinte", async () => {
  const sessao = sessaoFalsa({ renovar: async () => null });
  const { unmount } = await montar(sessao);
  const ws = await abrir();
  const outro = await cairEReabrir(ws, 4401);
  act(() => outro.fecharDoServidor(4401));
  await passar();
  expect(sessao.renovar).toHaveBeenCalledTimes(2);
  expect(sessao.sair).not.toHaveBeenCalled();
  unmount();
});

test("o aviso Sem conexão some com o primeiro retrato da conexão nova", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  const antes = WebSocketFalso.instancias.length;
  act(() => ws.fecharDoServidor(1006));
  act(() => void result.current.comandar({ tipo: "parar" }));
  expect(result.current.recusaGenerica).toBe(SEM_CONEXAO);
  await passar(1500);
  expect(WebSocketFalso.instancias.length).toBeGreaterThan(antes);
  const outro = await abrir();
  // aberta, mas ainda sem retrato: o aviso continua
  expect(result.current.recusaGenerica).toBe(SEM_CONEXAO);
  receber(outro, envelope());
  expect(result.current.recusaGenerica).toBeNull();
  unmount();
});

test("o retrato não apaga os outros avisos", async () => {
  const { result, unmount } = await montar();
  const ws = await abrir();
  receber(ws, envelope());
  receber(ws, { tipo: "erro", erro: "interno" });
  receber(ws, envelope());
  expect(result.current.recusaGenerica).toBe(RECUSA_GENERICA);
  unmount();
});
