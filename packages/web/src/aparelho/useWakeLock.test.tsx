import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Sonda } from "./sonda.ts";
import { useWakeLock } from "./useWakeLock.ts";

class TravaFalsa extends EventTarget {
  released = false;
  release = vi.fn(async () => {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event("release"));
  });
}

function instalarWakeLock(request?: () => Promise<TravaFalsa>) {
  const travas: TravaFalsa[] = [];
  const pedido = vi.fn(
    request ??
      (async () => {
        const trava = new TravaFalsa();
        travas.push(trava);
        return trava;
      }),
  );
  Object.defineProperty(navigator, "wakeLock", {
    value: { request: pedido },
    configurable: true,
  });
  return { pedido, travas };
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

function novaSonda(): Sonda {
  return { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
}

/** Deixa o `request` resolver. */
const assentar = () => act(async () => {});

function montar(ativo: boolean) {
  return renderHook((a: boolean) => useWakeLock(a), { initialProps: ativo });
}

afterEach(() => {
  Reflect.deleteProperty(document, "visibilityState");
  Reflect.deleteProperty(navigator, "wakeLock");
  delete window.__bdvSonda;
});

test("CEN-60 · pede a trava quando fica ativo", async () => {
  const { pedido } = instalarWakeLock();
  const { rerender } = montar(false);
  await assentar();
  expect(pedido).not.toHaveBeenCalled();
  rerender(true);
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);
  expect(pedido).toHaveBeenCalledWith("screen");
});

test("pede de novo ao voltar a ficar visível", async () => {
  const { pedido, travas } = instalarWakeLock();
  montar(true);
  await assentar();
  // o navegador solta a trava ao ocultar
  await act(async () => {
    mudarVisibilidade("hidden");
    await travas[0]?.release();
  });
  expect(pedido).toHaveBeenCalledTimes(1);
  mudarVisibilidade("visible");
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(2);
});

test("com a página oculta espera ela ficar visível para pedir", async () => {
  const { pedido } = instalarWakeLock();
  mudarVisibilidade("hidden");
  montar(true);
  await assentar();
  expect(pedido).not.toHaveBeenCalled();
  mudarVisibilidade("visible");
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);
});

test("solta quando deixa de ser ativo", async () => {
  const { pedido, travas } = instalarWakeLock();
  const { rerender, unmount } = montar(true);
  await assentar();
  rerender(false);
  expect(travas[0]?.release).toHaveBeenCalledTimes(1);
  mudarVisibilidade("visible");
  await assentar();
  expect(pedido).toHaveBeenCalledTimes(1);

  rerender(true);
  await assentar();
  unmount();
  expect(travas[1]?.release).toHaveBeenCalledTimes(1);
});

test("trava que chega depois de deixar de ser ativo é solta na hora", async () => {
  const trava = new TravaFalsa();
  let entregar: (t: TravaFalsa) => void = () => {};
  instalarWakeLock(
    () =>
      new Promise((resolver) => {
        entregar = resolver;
      }),
  );
  window.__bdvSonda = novaSonda();
  const { rerender } = montar(true);
  rerender(false);
  await act(async () => entregar(trava));
  expect(trava.release).toHaveBeenCalledTimes(1);
  expect(window.__bdvSonda.travaTela).toBe("solta");
});

test.each([
  ["sem suporte", undefined],
  ["com pedido recusado", () => Promise.reject(new DOMException("não", "NotAllowedError"))],
  [
    "com pedido que lança",
    () => {
      throw new Error("lançou");
    },
  ],
])("sem suporte, ou com pedido recusado ou que lança, não quebra: %s", async (_, request) => {
  if (request !== undefined) instalarWakeLock(request);
  window.__bdvSonda = novaSonda();
  const { rerender, unmount } = montar(true);
  await assentar();
  mudarVisibilidade("visible");
  await assentar();
  expect(window.__bdvSonda.travaTela).toBe("solta");
  rerender(false);
  unmount();
});

test("escreve travaTela na sonda só se ela existir", async () => {
  const { travas } = instalarWakeLock();
  const semSonda = montar(true);
  await assentar();
  semSonda.unmount();
  expect(window.__bdvSonda).toBeUndefined();

  window.__bdvSonda = novaSonda();
  const { rerender } = montar(true);
  await assentar();
  expect(window.__bdvSonda.travaTela).toBe("ativa");
  await act(async () => {
    await travas.at(-1)?.release();
  });
  expect(window.__bdvSonda.travaTela).toBe("solta");
  mudarVisibilidade("visible");
  await assentar();
  expect(window.__bdvSonda.travaTela).toBe("ativa");
  rerender(false);
  expect(window.__bdvSonda.travaTela).toBe("solta");
});
