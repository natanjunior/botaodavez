import { afterEach, expect, test, vi } from "vitest";
import { CanalFalso } from "../teste/CanalFalso.ts";
import { type Abas, criarAbas } from "./abas.ts";

const Canal = CanalFalso as unknown as typeof BroadcastChannel;
const criadas: Abas[] = [];

function aba(id: string): Abas {
  const a = criarAbas({ Canal, id });
  criadas.push(a);
  return a;
}

afterEach(() => {
  for (const a of criadas.splice(0)) a.fechar();
  CanalFalso.zerar();
  vi.unstubAllGlobals();
});

test("outra aba ocupada é vista depois da pergunta", () => {
  const mesa = aba("mesa");
  mesa.definir(true);
  // o telão abre depois: não ouviu o anúncio da mesa, e pergunta
  const telao = aba("telao");
  expect(telao.outraOcupada()).toBe(false);
  telao.perguntar();
  expect(telao.outraOcupada()).toBe(true);
  // a própria aba ocupada não conta como "outra"
  expect(mesa.outraOcupada()).toBe(false);
});

test("a aba que fecha deixa de contar como ocupada", () => {
  const mesa = aba("mesa");
  const telao = aba("telao");
  mesa.definir(true);
  expect(telao.outraOcupada()).toBe(true);
  // fechar a aba: o navegador dispara o `pagehide`
  window.dispatchEvent(new Event("pagehide"));
  expect(telao.outraOcupada()).toBe(false);
});

test("mudança de ocupada avisa quem assinou", () => {
  const mesa = aba("mesa");
  const telao = aba("telao");
  const ouvinte = vi.fn();
  const largar = telao.assinar(ouvinte);
  mesa.definir(true);
  expect(ouvinte).toHaveBeenCalledTimes(1);
  expect(telao.outraOcupada()).toBe(true);
  mesa.definir(false);
  expect(ouvinte).toHaveBeenCalledTimes(2);
  expect(telao.outraOcupada()).toBe(false);
  largar();
  mesa.definir(true);
  expect(ouvinte).toHaveBeenCalledTimes(2);
});

test("sem BroadcastChannel ninguém está ocupado", () => {
  vi.stubGlobal("BroadcastChannel", undefined);
  const a = criarAbas({ id: "a" });
  const b = criarAbas({ id: "b" });
  criadas.push(a, b);
  a.definir(true);
  b.perguntar();
  expect(b.outraOcupada()).toBe(false);
  expect(a.outraOcupada()).toBe(false);
});

test("mensagem estranha no canal é ignorada", () => {
  const telao = aba("telao");
  const intruso = new CanalFalso("bdv");
  intruso.postMessage({ tipo: "estado", aba: 7, ocupada: "sim" });
  intruso.postMessage("lixo");
  intruso.postMessage(null);
  expect(telao.outraOcupada()).toBe(false);
});

test("perguntarOcupada é true se outra aba responde ocupada em 300 ms", async () => {
  const outra = aba("outra");
  outra.definir(true);
  const nova = aba("nova");
  await expect(nova.perguntarOcupada(300)).resolves.toBe(true);
});

test("false sem resposta no prazo", async () => {
  vi.useFakeTimers();
  try {
    const livre = aba("livre");
    livre.definir(false);
    const nova = aba("nova");
    const resposta = nova.perguntarOcupada(300);
    await vi.advanceTimersByTimeAsync(299);
    let resolvida = false;
    void resposta.then(() => (resolvida = true));
    await Promise.resolve();
    expect(resolvida).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(resposta).resolves.toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test("false sem BroadcastChannel", async () => {
  vi.stubGlobal("BroadcastChannel", undefined);
  const a = criarAbas({ id: "a" });
  criadas.push(a);
  await expect(a.perguntarOcupada(300)).resolves.toBe(false);
});

test("uma aba de versão antiga, que só fala estado/ocupada, segura o envio", async () => {
  // a aba antiga só sabe responder à pergunta com o estado de hoje
  const antiga = new CanalFalso("bdv");
  antiga.addEventListener("message", (e) => {
    if ((e as MessageEvent).data?.tipo === "pergunta")
      antiga.postMessage({ tipo: "estado", aba: "antiga", ocupada: true });
  });
  const nova = aba("nova");
  await expect(nova.perguntarOcupada(300)).resolves.toBe(true);
});
