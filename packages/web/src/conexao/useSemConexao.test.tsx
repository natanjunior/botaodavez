import type { Ola, Retrato } from "@bdv/domain";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { TelaSemConexao } from "./TelaDaConexao.tsx";
import { type Jogo, useJogo } from "./useJogo.ts";
import { useSemConexao } from "./useSemConexao.ts";

const OLA: Ola = { tipo: "ola", papel: "jogador", token: "a".repeat(22) };
const ENTRAR: Retrato = { tipo: "entrar", codigo: "K7M4Q", nomeJogo: "Festa" };
const LIMITE_REDE = "Muitas tentativas a partir desta rede. Tentando de novo em instantes.";
const EM_INSTANTES = "Tentando de novo em instantes";

let versao = 0;

function opcoes() {
  return {
    codigo: "K7M4Q",
    ola: () => OLA,
    urlServidor: "http://localhost:8787",
    WebSocket: WebSocketFalso as unknown as typeof WebSocket,
  };
}

/** O `useJogo` de verdade (com o `WebSocketFalso`) e o `useSemConexao` em cima dele. */
function montar() {
  return renderHook(() => {
    const jogo = useJogo(opcoes());
    return { jogo, sem: useSemConexao(jogo) };
  });
}

/** Anda o relógio falso e deixa o `partysocket` criar o socket (ver `conexao.test.ts`). */
async function passar(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

/** Anda de 100 em 100 ms até o `partysocket` criar o socket de número `n`. */
async function ateOSocket(n: number): Promise<WebSocketFalso> {
  for (let i = 0; i < 200 && WebSocketFalso.instancias.length < n; i++) await passar(100);
  expect(WebSocketFalso.instancias).toHaveLength(n);
  return WebSocketFalso.ultima();
}

function retrato(ws: WebSocketFalso, r: Retrato = ENTRAR) {
  versao += 1;
  act(() => ws.receber({ tipo: "retrato", carga: "A", versao, gravacao: null, retrato: r }));
}

function definirOnLine(valor: boolean) {
  Object.defineProperty(navigator, "onLine", { value: valor, configurable: true });
  act(() => {
    window.dispatchEvent(new Event(valor ? "online" : "offline"));
  });
}

type JogoDoHook = Parameters<typeof useSemConexao>[0];

/** Um `Jogo` de mentira, para o que a conexão de verdade não deixa isolar (o teto de 5 s). */
function jogoFalso(parcial: Partial<JogoDoHook> = {}): JogoDoHook {
  return {
    retrato: null,
    precisaAtualizar: false,
    estado: "reconectando",
    fechamento: 1006,
    tentarAgora: () => true,
    esperaLimiteAte: null,
    mudancas: 1,
    inicioSemRetrato: Date.now(),
    ...parcial,
  } satisfies Pick<Jogo, keyof JogoDoHook>;
}

beforeEach(() => {
  vi.useFakeTimers();
  WebSocketFalso.instancias = [];
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "onLine");
});

test("o prazo conta da montagem, não da abertura", async () => {
  const inicio = Date.now();
  const { result, unmount } = montar();
  // como no N1: o socket abre e cai três vezes sem nenhum retrato
  for (let n = 1; n <= 3; n++) {
    const ws = await ateOSocket(n);
    act(() => ws.abrir());
    await passar(200);
    act(() => ws.fecharDoServidor(1006));
  }
  expect(Date.now() - inicio).toBeLessThan(10_000);
  expect(result.current.sem.motivo).toBeNull();
  await passar(inicio + 10_000 - Date.now() - 1);
  expect(result.current.sem.motivo).toBeNull();
  await passar(1);
  expect(result.current.sem.motivo).toBe("rede");
  unmount();
});

test("reabrir depois de 30 s na tela não mostra a T11 antes de mais 10 s", async () => {
  const { result, unmount } = montar();
  const ws = await ateOSocket(1);
  act(() => ws.abrir());
  // o código não existe: o formulário fica na tela, sem retrato e sem T11
  act(() => ws.fecharDoServidor(4404));
  await passar(30_000);
  expect(result.current.sem.motivo).toBeNull();
  // o mesmo código digitado de novo
  act(() => result.current.jogo.reabrir());
  expect(result.current.sem.motivo).toBeNull();
  await passar(9_000);
  expect(result.current.sem.motivo).toBeNull();
  await passar(1_000);
  expect(result.current.sem.motivo).toBe("rede");
  unmount();
});

test("sai sozinha quando o primeiro retrato chega", async () => {
  const { result, unmount } = montar();
  await passar(10_000);
  expect(result.current.sem.motivo).toBe("rede");
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  retrato(ws);
  expect(result.current.sem.motivo).toBeNull();
  unmount();
});

test("TENTAR AGORA chama tentarAgora e fica carregando até a próxima mudança da conexão", async () => {
  const { result, unmount } = montar();
  const ws = await ateOSocket(1);
  act(() => ws.abrir());
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.sem.tentando).toBe(false);
  act(() => result.current.sem.tentarAgora());
  expect(result.current.sem.tentando).toBe(true);
  const nova = await ateOSocket(2);
  expect(result.current.sem.tentando).toBe(true);
  act(() => nova.abrir());
  expect(result.current.sem.tentando).toBe(false);
  unmount();
});

test("offline, TENTAR AGORA volta a ficar livre depois da tentativa que cai de novo com o mesmo código", async () => {
  const { result, unmount } = montar();
  definirOnLine(false);
  const ws = await ateOSocket(1);
  act(() => ws.fecharDoServidor(1006));
  expect(result.current.sem.motivo).toBe("rede");
  act(() => result.current.sem.tentarAgora());
  expect(result.current.sem.tentando).toBe(true);
  const nova = await ateOSocket(2);
  const { estado, fechamento } = result.current.jogo;
  act(() => nova.fecharDoServidor(1006));
  // nada mudou de valor, só a contagem das mudanças
  expect(result.current.jogo.estado).toBe(estado);
  expect(result.current.jogo.fechamento).toBe(fechamento);
  expect(result.current.sem.tentando).toBe(false);
  expect(result.current.sem.motivo).toBe("rede");
  unmount();
});

test("TENTAR AGORA que não age não liga o carregando", () => {
  const tentarAgora = vi.fn(() => false);
  const { result } = renderHook(() => useSemConexao(jogoFalso({ tentarAgora })));
  act(() => result.current.tentarAgora());
  expect(tentarAgora).toHaveBeenCalledTimes(1);
  expect(result.current.tentando).toBe(false);
});

test("TENTAR AGORA solta em 5 s se nada vier", () => {
  const jogo = jogoFalso();
  const { result } = renderHook(() => useSemConexao(jogo));
  act(() => result.current.tentarAgora());
  expect(result.current.tentando).toBe(true);
  act(() => {
    vi.advanceTimersByTime(4_999);
  });
  expect(result.current.tentando).toBe(true);
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(result.current.tentando).toBe(false);
});

/** A T11 como as telas a usam: o `useJogo`, o `useSemConexao` e a `TelaSemConexao`. */
function Tela() {
  const jogo = useJogo(opcoes());
  const sem = useSemConexao(jogo);
  if (sem.motivo === null) return <p>CARREGANDO</p>;
  return (
    <TelaSemConexao
      texto="rede"
      motivo={sem.motivo}
      tentarAgora={sem.tentarAgora}
      tentando={sem.tentando}
      limiteAte={sem.limiteAte}
    />
  );
}

test("4429 sem retrato mostra o texto da rede e TENTAR AGORA travada", async () => {
  render(<Tela />);
  const ws = await ateOSocket(1);
  act(() => ws.abrir());
  act(() => ws.receber({ tipo: "erro", erro: "limite", esperarMs: 30_000 }));
  act(() => ws.fecharDoServidor(4429));
  // na hora, sem esperar os 10 s
  const apoio = [...document.querySelectorAll(".mensagem-apoio")].map((e) => e.textContent);
  expect(apoio).toEqual([LIMITE_REDE]);
  const tecla = screen.getByRole("button", { name: "TENTAR AGORA" });
  expect(tecla.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText(EM_INSTANTES)).toBeDefined();
  await passar(29_000);
  expect(tecla.getAttribute("aria-disabled")).toBe("true");
  await passar(1_000);
  expect(screen.queryByText(EM_INSTANTES)).toBeNull();
  expect(screen.getByRole("button", { name: "TENTAR AGORA" }).getAttribute("aria-disabled")).toBe(
    null,
  );
});
