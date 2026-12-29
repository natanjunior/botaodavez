import type { MensagemCliente, Retrato, RodadaVisivel } from "@bdv/domain";
import { act, render, renderHook } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useRef } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { __zerarAbas, criarAbas } from "../aparelho/abas.ts";
import type { Sonda } from "../aparelho/sonda.ts";
import type { RecusaContada } from "../conexao/useJogo.ts";
import { CanalFalso } from "../teste/CanalFalso.ts";
import { esquecerMemorias, memoriaDe, registrarRetrato } from "./memoriaDaPagina.ts";
import { ESPERA_OUTRAS_ABAS_MS, useRodadaJogador } from "./useRodadaJogador.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type Props = Parameters<typeof useRodadaJogador>[0];
type Apertar = (instante: number) => void;

const CODIGO = "K7M4Q";

function rodada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return {
    id: "r1",
    numero: 1,
    estado: "emAndamento",
    duracaoAmareloMs: 1500,
    escalados: ["ana", "pedro"],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

function retratoJogo(r: RodadaVisivel): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: CODIGO,
    nomeJogo: "Noite",
    publico: "jogador",
    eu: "ana",
    jogadores: [],
    pedidos: [],
    escalacao: ["ana", "pedro"],
    bloqueioJogar: null,
    empate: null,
    rodada: r,
    ultimosVencedores: [],
    placar: [],
  };
}

/** Monta o hook com a chegada da rodada `atras` ms antes de agora (gravada na memória, como o `aoRetrato`). */
function montar(p: { atras?: number; enviar?: () => boolean; r?: RodadaVisivel } = {}) {
  const r = p.r ?? rodada();
  memoriaDe(CODIGO).chegadaDaRodada.set(r.id, performance.now() - (p.atras ?? 0));
  const enviar = vi.fn<(m: MensagemCliente) => boolean>(p.enviar ?? (() => true));
  const tocar = vi.fn();
  const props: Props = {
    codigo: CODIGO,
    rodada: r,
    eu: "ana",
    conexaoN: 1,
    foraDesta: false,
    enviar,
    ultimaRecusa: null,
    tocar,
  };
  const hook = renderHook((q: Props) => useRodadaJogador(q), { initialProps: props });
  return { ...hook, enviar, tocar, props };
}

function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** Leva o hook até o quadro do verde e devolve o instante do quadro. */
function ateOVerde(amareloRestante: number): number {
  avancar(amareloRestante);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  return performance.now();
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function responder(resposta: unknown, rodadaId = "r1") {
  return { tipo: "responder", rodadaId, resposta };
}

beforeEach(() => {
  vi.stubGlobal("BroadcastChannel", CanalFalso);
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
  __zerarAbas();
  CanalFalso.zerar();
  vi.unstubAllGlobals();
  esquecerMemorias();
  delete window.__bdvSonda;
  Reflect.deleteProperty(document, "visibilityState");
});

test("CEN-27 · amarelo contado da chegada, verde no quadro", () => {
  const { result } = montar({ atras: 400 });
  expect(result.current.estado).toBe("amarelo");
  avancar(1099);
  expect(result.current.estado).toBe("amarelo");
  avancar(1);
  // o setTimeout acabou, mas o verde só vale no quadro
  expect(result.current.estado).toBe("amarelo");
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(result.current.estado).toBe("verde");
});

test("volta depois do amarelo com um retrato novo no meio é não apertou", () => {
  const { result, rerender, props, enviar } = montar();
  avancar(500);
  // um retrato novo (Pedro respondeu) chega no meio do amarelo, com outra chegada
  const nova = rodada({ respondeu: ["pedro"] });
  registrarRetrato(memoriaDe(CODIGO), retratoJogo(nova), {
    conexao: 1,
    chegada: performance.now(),
  });
  rerender({ ...props, rodada: nova });
  mudarVisibilidade("hidden");
  // 1600 ms desde a chegada original; seriam 1100 desde a do retrato novo
  avancar(1100);
  mudarVisibilidade("visible");
  expect(result.current.estado).toBe("naoApertou");
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
});

test("remontar no amarelo continua da chegada original", () => {
  const primeira = montar();
  avancar(1000);
  primeira.unmount();
  const { result } = renderHook((q: Props) => useRodadaJogador(q), {
    initialProps: primeira.props,
  });
  expect(result.current.estado).toBe("amarelo");
  avancar(499);
  expect(result.current.estado).toBe("amarelo");
  avancar(1);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(result.current.estado).toBe("verde");
});

test("CEN-28 · tempo = toque − quadro e responder enviado na hora", () => {
  const { result, enviar } = montar();
  const inicioVerde = ateOVerde(1500);
  expect(result.current.estado).toBe("verde");
  act(() => result.current.apertar(inicioVerde + 312.4));
  expect(result.current.estado).toBe("apertou");
  expect(result.current.tempoMs).toBe(312);
  expect(enviar).toHaveBeenCalledTimes(1);
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "tempo", ms: 312 }));
  const local = memoriaDe(CODIGO).respostas.get("r1");
  expect(local).toEqual({
    resposta: { tipo: "tempo", ms: 312 },
    confirmada: false,
    enviadaNaConexao: 1,
  });
});

test("CEN-29 · toque no amarelo queima, envia queimou e toca queimou depois de guardar", () => {
  const { result, enviar, tocar } = montar();
  const guardadaAoTocar: unknown[] = [];
  tocar.mockImplementation(() =>
    guardadaAoTocar.push(memoriaDe(CODIGO).respostas.get("r1")?.resposta),
  );
  avancar(700);
  act(() => result.current.apertar(performance.now()));
  expect(result.current.estado).toBe("queimou");
  expect(result.current.tempoMs).toBeNull();
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "queimou" }));
  expect(tocar).toHaveBeenCalledTimes(1);
  expect(tocar).toHaveBeenCalledWith("queimou");
  expect(guardadaAoTocar).toEqual([{ tipo: "queimou" }]);
  // o amarelo não segue: nada de verde depois
  avancar(20000);
  expect(result.current.estado).toBe("queimou");
  expect(enviar).toHaveBeenCalledTimes(1);
});

test("toque entre o fim do amarelo e o quadro queima", () => {
  const { result, enviar } = montar();
  avancar(1500);
  act(() => result.current.apertar(performance.now()));
  expect(result.current.estado).toBe("queimou");
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "queimou" }));
});

test("toque com carimbo anterior ao quadro, tratado depois dele, queima", () => {
  const { result, enviar } = montar();
  const inicioVerde = ateOVerde(1500);
  expect(result.current.estado).toBe("verde");
  act(() => result.current.apertar(inicioVerde - 1));
  expect(result.current.estado).toBe("queimou");
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "queimou" }));
  expect(enviar).not.toHaveBeenCalledWith(responder({ tipo: "tempo", ms: 0 }));
});

test("toque depois de 10 s com o timer atrasado é não apertou", () => {
  const { result, enviar } = montar();
  const inicioVerde = ateOVerde(1500);
  act(() => result.current.apertar(inicioVerde + 10500));
  expect(result.current.estado).toBe("naoApertou");
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
});

test("CEN-32 · 10 s sem toque é não apertou", () => {
  const { result, enviar } = montar();
  ateOVerde(1500);
  avancar(9999);
  expect(result.current.estado).toBe("verde");
  expect(enviar).not.toHaveBeenCalled();
  avancar(1);
  expect(result.current.estado).toBe("naoApertou");
  expect(enviar).toHaveBeenCalledTimes(1);
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
});

test("CEN-35 · toque duplo não muda nada", () => {
  const { result, enviar } = montar();
  const inicioVerde = ateOVerde(1500);
  act(() => result.current.apertar(inicioVerde + 250));
  act(() => result.current.apertar(inicioVerde + 260));
  avancar(20000);
  expect(result.current.estado).toBe("apertou");
  expect(result.current.tempoMs).toBe(250);
  expect(enviar).toHaveBeenCalledTimes(1);
});

test("D-58 · oculta e volta no amarelo continua; volta depois dele, não apertou; oculta no verde, não apertou", () => {
  // volta ainda dentro do amarelo: o verde vem no que faltava, contado da chegada
  const a = montar();
  avancar(500);
  mudarVisibilidade("hidden");
  avancar(5000);
  expect(a.result.current.estado).toBe("amarelo");
  a.unmount();
  esquecerMemorias();

  const b = montar();
  avancar(300);
  mudarVisibilidade("hidden");
  avancar(400);
  mudarVisibilidade("visible");
  expect(b.result.current.estado).toBe("amarelo");
  avancar(799);
  expect(b.result.current.estado).toBe("amarelo");
  avancar(1);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(b.result.current.estado).toBe("verde");
  expect(b.enviar).not.toHaveBeenCalled();
  b.unmount();
  esquecerMemorias();

  // volta depois do fim do amarelo
  const c = montar();
  avancar(500);
  mudarVisibilidade("hidden");
  avancar(1000);
  mudarVisibilidade("visible");
  expect(c.result.current.estado).toBe("naoApertou");
  expect(c.enviar).toHaveBeenCalledTimes(1);
  expect(c.enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
  c.unmount();
  esquecerMemorias();

  // oculta no verde e volta logo
  const d = montar();
  ateOVerde(1500);
  mudarVisibilidade("hidden");
  avancar(10);
  mudarVisibilidade("visible");
  expect(d.result.current.estado).toBe("naoApertou");
  expect(d.enviar).toHaveBeenCalledTimes(1);
  expect(d.enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
  // o timer do limite foi cancelado: nada sai de novo
  avancar(20000);
  expect(d.enviar).toHaveBeenCalledTimes(1);
});

test("CEN-36 · rodada parada cancela os timers", () => {
  const { result, rerender, props, enviar } = montar();
  avancar(700);
  rerender({ ...props, rodada: rodada({ estado: "parada" }) });
  avancar(20000);
  expect(enviar).not.toHaveBeenCalled();
  expect(result.current.estado).not.toBe("verde");
  // parada no verde também
  esquecerMemorias();
  const outra = montar({ r: rodada({ id: "r2" }) });
  ateOVerde(1500);
  outra.rerender({ ...outra.props, rodada: rodada({ id: "r2", estado: "parada" }) });
  avancar(20000);
  expect(outra.enviar).not.toHaveBeenCalled();
});

test("nenhum som no verde", () => {
  const { result, tocar } = montar();
  const inicioVerde = ateOVerde(1500);
  avancar(2000);
  expect(tocar).not.toHaveBeenCalled();
  act(() => result.current.apertar(inicioVerde + 2100));
  expect(tocar).not.toHaveBeenCalled();
});

test("o responder conta na sonda", () => {
  const sonda: Sonda = { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
  window.__bdvSonda = sonda;
  const { result } = montar();
  const inicioVerde = ateOVerde(1500);
  act(() => result.current.apertar(inicioVerde + 200));
  expect(sonda.respostas).toBe(1);
});

test("enviar que devolve false deixa a resposta sem conexão de envio", () => {
  const { result } = montar({ enviar: () => false });
  const inicioVerde = ateOVerde(1500);
  act(() => result.current.apertar(inicioVerde + 200));
  expect(memoriaDe(CODIGO).respostas.get("r1")?.enviadaNaConexao).toBeNull();
  expect(result.current.estado).toBe("apertou");
});

test("sem chegada na memória usa a da montagem e a grava", () => {
  const props: Props = {
    codigo: CODIGO,
    rodada: rodada(),
    eu: "ana",
    conexaoN: 1,
    foraDesta: false,
    enviar: vi.fn(() => true),
    ultimaRecusa: null,
    tocar: vi.fn(),
  };
  const agora = performance.now();
  const { result } = renderHook((q: Props) => useRodadaJogador(q), { initialProps: props });
  expect(memoriaDe(CODIGO).chegadaDaRodada.get("r1")).toBe(agora);
  expect(result.current.estado).toBe("amarelo");
});

// ── Task 7: reenvio, o servidor vence e rodada que a página não viu começar ──

/** Recusa contada como o `useJogo` entrega. */
function recusa(codigo: RecusaContada["codigo"], n: number): RecusaContada {
  return { codigo, n };
}

/** Toca no verde (com `enviar` do teste) e devolve o hook. */
function apertarNoVerde(p: { enviar?: () => boolean; ms?: number } = {}) {
  const montado = montar(p.enviar === undefined ? {} : { enviar: p.enviar });
  const inicioVerde = ateOVerde(1500);
  act(() => montado.result.current.apertar(inicioVerde + (p.ms ?? 250)));
  return montado;
}

test("CEN-37 · enviar falhou: reenvia no primeiro retrato da conexão nova, não no aberta", () => {
  let online = false;
  const m = apertarNoVerde({ enviar: () => online });
  expect(m.enviar).toHaveBeenCalledTimes(1);
  online = true;
  // a conexão abriu (o `aberta` re-renderiza a tela), mas nenhum retrato novo chegou
  m.rerender({ ...m.props });
  expect(m.enviar).toHaveBeenCalledTimes(1);
  // o primeiro retrato da conexão nova
  m.rerender({ ...m.props, conexaoN: 2, rodada: rodada() });
  expect(m.enviar).toHaveBeenCalledTimes(2);
  expect(m.enviar).toHaveBeenLastCalledWith(responder({ tipo: "tempo", ms: 250 }));
  expect(memoriaDe(CODIGO).respostas.get("r1")?.enviadaNaConexao).toBe(2);
  // outro retrato da mesma conexão: nada
  m.rerender({ ...m.props, conexaoN: 2, rodada: rodada({ respondeu: ["pedro"] }) });
  expect(m.enviar).toHaveBeenCalledTimes(2);
});

test("reenvia em cada conexão nova até confirmar", () => {
  const m = apertarNoVerde();
  expect(m.enviar).toHaveBeenCalledTimes(1);
  m.rerender({ ...m.props, conexaoN: 2, rodada: rodada() });
  m.rerender({ ...m.props, conexaoN: 3, rodada: rodada() });
  expect(m.enviar).toHaveBeenCalledTimes(3);
  m.rerender({ ...m.props, conexaoN: 3, rodada: rodada({ respondeu: ["ana"] }) });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(true);
  m.rerender({ ...m.props, conexaoN: 4, rodada: rodada() });
  expect(m.enviar).toHaveBeenCalledTimes(3);
});

test("não reenvia se a rodada mudou, fechou ou já me tem em respondeu", () => {
  // a rodada mudou
  const a = apertarNoVerde({ enviar: () => false });
  a.rerender({ ...a.props, conexaoN: 2, rodada: rodada({ id: "r2", respondeu: [] }) });
  expect(a.enviar).not.toHaveBeenCalledWith(responder({ tipo: "tempo", ms: 250 }, "r2"));
  expect(a.enviar).toHaveBeenCalledTimes(1);
  a.unmount();
  esquecerMemorias();

  // a rodada fechou
  const b = apertarNoVerde({ enviar: () => false });
  b.rerender({ ...b.props, conexaoN: 2, rodada: rodada({ estado: "fechada" }) });
  expect(b.enviar).toHaveBeenCalledTimes(1);
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(true);
  b.unmount();
  esquecerMemorias();

  // o servidor já me tem em respondeu
  const c = apertarNoVerde({ enviar: () => false });
  c.rerender({ ...c.props, conexaoN: 2, rodada: rodada({ respondeu: ["ana"] }) });
  expect(c.enviar).toHaveBeenCalledTimes(1);
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(true);
});

test("respostaDuplicada para o reenvio", () => {
  const m = apertarNoVerde();
  m.rerender({ ...m.props, conexaoN: 2, rodada: rodada() });
  expect(m.enviar).toHaveBeenCalledTimes(2);
  m.rerender({
    ...m.props,
    conexaoN: 2,
    rodada: rodada(),
    ultimaRecusa: recusa("respostaDuplicada", 1),
  });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(true);
  m.rerender({
    ...m.props,
    conexaoN: 3,
    rodada: rodada(),
    ultimaRecusa: recusa("respostaDuplicada", 1),
  });
  expect(m.enviar).toHaveBeenCalledTimes(2);
});

test("recusa antiga ou de outro tipo não confirma; respostaInvalida avisa no console", () => {
  const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  const montado = montar();
  // uma recusa que já existia antes do envio
  montado.rerender({ ...montado.props, ultimaRecusa: recusa("respostaDuplicada", 1) });
  const inicioVerde = ateOVerde(1500);
  act(() => montado.result.current.apertar(inicioVerde + 250));
  montado.rerender({ ...montado.props, ultimaRecusa: recusa("respostaDuplicada", 1) });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(false);
  montado.rerender({ ...montado.props, ultimaRecusa: recusa("nomeEmUso", 2) });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(false);
  montado.rerender({ ...montado.props, ultimaRecusa: recusa("respostaInvalida", 3) });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(false);
  expect(aviso).toHaveBeenCalledWith("recusa respostaInvalida");
  aviso.mockRestore();
});

test("enviar que devolve false no toque (ola pendente) sai no reenvio do primeiro retrato", () => {
  let olaFeito = false;
  const m = apertarNoVerde({ enviar: () => olaFeito });
  expect(memoriaDe(CODIGO).respostas.get("r1")?.enviadaNaConexao).toBeNull();
  olaFeito = true;
  m.rerender({ ...m.props, conexaoN: 2, rodada: rodada() });
  expect(m.enviar).toHaveBeenCalledTimes(2);
  expect(m.enviar).toHaveBeenLastCalledWith(responder({ tipo: "tempo", ms: 250 }));
  expect(memoriaDe(CODIGO).respostas.get("r1")?.enviadaNaConexao).toBe(2);
});

test("CEN-40 · mediu tempo offline e a mesa fechou sem ele: mostra NÃO APERTOU", () => {
  const m = apertarNoVerde({ enviar: () => false });
  expect(m.result.current.estado).toBe("apertou");
  m.rerender({
    ...m.props,
    conexaoN: 2,
    rodada: rodada({
      estado: "fechada",
      respondeu: ["ana"],
      respostas: { ana: { tipo: "naoApertou" } },
    }),
  });
  expect(m.result.current.estado).toBe("naoApertou");
  expect(m.result.current.tempoMs).toBeNull();
  expect(m.enviar).toHaveBeenCalledTimes(1);
  // a resposta local fica na memória, confirmada
  expect(memoriaDe(CODIGO).respostas.get("r1")).toEqual({
    resposta: { tipo: "tempo", ms: 250 },
    confirmada: true,
    enviadaNaConexao: null,
  });
});

test("tique no meio do verde local: NÃO APERTOU sem toque possível", () => {
  const m = montar();
  const inicioVerde = ateOVerde(1500);
  expect(m.result.current.estado).toBe("verde");
  m.rerender({
    ...m.props,
    rodada: rodada({ respondeu: ["ana"], respostas: { ana: { tipo: "naoApertou" } } }),
  });
  expect(m.result.current.estado).toBe("naoApertou");
  act(() => m.result.current.apertar(inicioVerde + 300));
  expect(m.result.current.estado).toBe("naoApertou");
  avancar(20000);
  expect(m.enviar).not.toHaveBeenCalled();
});

test("recarregou depois de apertar: APERTOU com o tempo do servidor, sem mandar nada", () => {
  const props: Props = {
    codigo: CODIGO,
    rodada: rodada({ respondeu: ["ana"], respostas: { ana: { tipo: "tempo", ms: 300 } } }),
    eu: "ana",
    conexaoN: 1,
    foraDesta: true,
    enviar: vi.fn(() => true),
    ultimaRecusa: null,
    tocar: vi.fn(),
  };
  const { result } = renderHook((q: Props) => useRodadaJogador(q), { initialProps: props });
  expect(result.current.estado).toBe("apertou");
  expect(result.current.tempoMs).toBe(300);
  avancar(20000);
  act(() => result.current.apertar(performance.now()));
  expect(props.enviar).not.toHaveBeenCalled();
  expect(result.current.tempoMs).toBe(300);
});

/** A página recém-aberta, fora desta rodada (D-65). */
function montarForaDesta(p: { r?: RodadaVisivel; enviar?: () => boolean } = {}) {
  const enviar = vi.fn<(m: MensagemCliente) => boolean>(p.enviar ?? (() => true));
  const props: Props = {
    codigo: CODIGO,
    rodada: p.r ?? rodada(),
    eu: "ana",
    conexaoN: 1,
    foraDesta: true,
    enviar,
    ultimaRecusa: null,
    tocar: vi.fn(),
  };
  const hook = renderHook((q: Props) => useRodadaJogador(q), { initialProps: props });
  return { ...hook, enviar, props };
}

async function esperarAbas() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ESPERA_OUTRAS_ABAS_MS);
  });
}

test("CEN-41 · página recém-aberta mostra fora desta rodada e o toque não manda tempo", async () => {
  const { result, rerender, enviar, props } = montarForaDesta();
  expect(result.current.estado).toBe("naoApertou");
  await esperarAbas();
  avancar(20000);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  act(() => result.current.apertar(performance.now()));
  rerender({ ...props, conexaoN: 2, rodada: rodada() });
  expect(result.current.estado).toBe("naoApertou");
  expect(result.current.tempoMs).toBeNull();
  expect(enviar.mock.calls.every(([m]) => JSON.stringify(m).includes("naoApertou"))).toBe(true);
});

test("página recém-aberta fora desta, sem outra aba, manda naoApertou uma vez", async () => {
  const { result, rerender, enviar, props } = montarForaDesta();
  expect(enviar).not.toHaveBeenCalled();
  await esperarAbas();
  expect(enviar).toHaveBeenCalledTimes(1);
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "naoApertou" }));
  expect(result.current.estado).toBe("naoApertou");
  // um retrato novo da mesma conexão não manda de novo
  rerender({ ...props, rodada: rodada() });
  await esperarAbas();
  expect(enviar).toHaveBeenCalledTimes(1);
});

test("com outra aba ocupada, não manda nada", async () => {
  const outra = criarAbas({ id: "outra" });
  outra.definir(true);
  try {
    const { enviar } = montarForaDesta();
    await esperarAbas();
    avancar(20000);
    expect(enviar).not.toHaveBeenCalled();
    expect(memoriaDe(CODIGO).respostas.has("r1")).toBe(false);
  } finally {
    outra.fechar();
  }
});

test("naoApertou recusado com respostaDuplicada não mostra aviso", async () => {
  const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { result, rerender, enviar, props } = montarForaDesta();
  await esperarAbas();
  expect(enviar).toHaveBeenCalledTimes(1);
  const recusa: RecusaContada = { n: 1, codigo: "respostaDuplicada" };
  rerender({ ...props, rodada: rodada(), ultimaRecusa: recusa });
  expect(aviso).not.toHaveBeenCalled();
  expect(result.current.estado).toBe("naoApertou");
  expect(memoriaDe(CODIGO).respostas.get("r1")?.confirmada).toBe(true);
  aviso.mockRestore();
});

test("quem já respondeu nesta rodada não manda de novo", async () => {
  const { enviar } = montarForaDesta({
    r: rodada({ respondeu: ["ana"], respostas: { ana: { tipo: "naoApertou" } } }),
  });
  await esperarAbas();
  expect(enviar).not.toHaveBeenCalled();
  // nem com a resposta guardada nesta página (outra montagem)
  esquecerMemorias();
  memoriaDe(CODIGO).respostas.set("r1", {
    resposta: { tipo: "naoApertou" },
    confirmada: false,
    enviadaNaConexao: 1,
  });
  const segunda = montarForaDesta();
  await esperarAbas();
  expect(segunda.enviar).not.toHaveBeenCalled();
});

test("D-59 · a mesma página que perdeu o começo joga com o amarelo inteiro", () => {
  const memoria = memoriaDe(CODIGO);
  // a página já viu o jogo na conexão 1, antes da rodada
  registrarRetrato(
    memoria,
    { ...retratoJogo(rodada()), rodada: null },
    {
      conexao: 1,
      chegada: performance.now(),
    },
  );
  avancar(5000);
  // a rodada começou com a conexão caída; o primeiro retrato dela chega na conexão 2
  const r = rodada({ respondeu: ["pedro"] });
  registrarRetrato(memoria, retratoJogo(r), { conexao: 2, chegada: performance.now() });
  expect(memoria.foraDesta.has("r1")).toBe(false);
  const enviar = vi.fn(() => true);
  const props: Props = {
    codigo: CODIGO,
    rodada: r,
    eu: "ana",
    conexaoN: 2,
    foraDesta: false,
    enviar,
    ultimaRecusa: null,
    tocar: vi.fn(),
  };
  const { result } = renderHook((q: Props) => useRodadaJogador(q), { initialProps: props });
  expect(result.current.estado).toBe("amarelo");
  avancar(1499);
  expect(result.current.estado).toBe("amarelo");
  avancar(1);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(result.current.estado).toBe("verde");
  const inicioVerde = performance.now();
  act(() => result.current.apertar(inicioVerde + 400));
  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "tempo", ms: 400 }));
});

test("remontar no meio da rodada não recomeça o amarelo", () => {
  const primeira = apertarNoVerde({ ms: 280 });
  primeira.unmount();
  // StrictMode monta, desmonta e monta de novo; troca de módulo remonta o hook
  const { result } = renderHook((q: Props) => useRodadaJogador(q), {
    initialProps: primeira.props,
    wrapper: StrictMode,
  });
  expect(result.current.estado).toBe("apertou");
  expect(result.current.tempoMs).toBe(280);
  avancar(20000);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(result.current.estado).toBe("apertou");
  expect(primeira.enviar).toHaveBeenCalledTimes(1);
});

/** O hook num filho: o `aoMontar` entrega o `apertar` a quem está em volta. */
function Jogador({ aoMontar, ...props }: Props & { aoMontar(apertar: Apertar): void }) {
  aoMontar(useRodadaJogador(props).apertar);
  return null;
}

/**
 * Toca no efeito de layout do pai: roda no commit, com o amarelo já no DOM e antes dos efeitos
 * passivos (o mesmo intervalo em que um dedo pode encostar).
 */
function ToqueNoCommit(props: Props) {
  const apertar = useRef<Apertar>(() => {});
  useLayoutEffect(() => {
    apertar.current(performance.now());
  }, []);
  return (
    <Jogador
      {...props}
      aoMontar={(f) => {
        apertar.current = f;
      }}
    />
  );
}

test("o toque no quadro em que o amarelo é desenhado já queima", () => {
  const r = rodada();
  memoriaDe(CODIGO).chegadaDaRodada.set(r.id, performance.now());
  const enviar = vi.fn<(m: MensagemCliente) => boolean>(() => true);

  render(
    <ToqueNoCommit
      codigo={CODIGO}
      rodada={r}
      eu="ana"
      conexaoN={1}
      foraDesta={false}
      enviar={enviar}
      ultimaRecusa={null}
      tocar={() => {}}
    />,
  );

  expect(enviar).toHaveBeenCalledWith(responder({ tipo: "queimou" }));
});
