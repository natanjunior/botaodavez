import { renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useVisibilidade } from "./useVisibilidade.ts";

function definirVisibilidade(valor: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: valor, configurable: true });
}

function mudarVisibilidade(valor: DocumentVisibilityState) {
  definirVisibilidade(valor);
  document.dispatchEvent(new Event("visibilitychange"));
}

/** O jsdom pode não ter o `PageTransitionEvent`: um `Event` com `persisted` basta. */
function transicao(tipo: "pageshow" | "pagehide", persisted: boolean) {
  const evento = new Event(tipo);
  Object.defineProperty(evento, "persisted", { value: persisted });
  window.dispatchEvent(evento);
}

function montar() {
  const chamadas = { aoOcultar: vi.fn(), aoMostrar: vi.fn(), aoVoltarARede: vi.fn() };
  return { ...renderHook(() => useVisibilidade(chamadas)), ...chamadas };
}

afterEach(() => {
  Reflect.deleteProperty(document, "visibilityState");
});

test("ocultar e pagehide chamam aoOcultar", () => {
  const { aoOcultar, aoMostrar } = montar();
  mudarVisibilidade("hidden");
  expect(aoOcultar).toHaveBeenCalledTimes(1);
  transicao("pagehide", false);
  expect(aoOcultar).toHaveBeenCalledTimes(2);
  expect(aoMostrar).not.toHaveBeenCalled();
});

test("visível e pageshow do bfcache (persisted true) chamam aoMostrar", () => {
  const { aoOcultar, aoMostrar } = montar();
  mudarVisibilidade("visible");
  expect(aoMostrar).toHaveBeenCalledTimes(1);
  transicao("pageshow", true);
  expect(aoMostrar).toHaveBeenCalledTimes(2);
  expect(aoOcultar).not.toHaveBeenCalled();
});

test("pageshow da carga (persisted false) não chama aoMostrar", () => {
  const { aoMostrar } = montar();
  transicao("pageshow", false);
  expect(aoMostrar).not.toHaveBeenCalled();
});

test("online com a página oculta não chama aoVoltarARede", () => {
  const { aoVoltarARede } = montar();
  definirVisibilidade("hidden");
  window.dispatchEvent(new Event("online"));
  expect(aoVoltarARede).not.toHaveBeenCalled();
});

test("online com a página visível chama", () => {
  const { aoVoltarARede } = montar();
  definirVisibilidade("visible");
  window.dispatchEvent(new Event("online"));
  expect(aoVoltarARede).toHaveBeenCalledTimes(1);
});

test("usa os callbacks do último render e tira os ouvintes ao desmontar", () => {
  const antigo = vi.fn();
  const novo = vi.fn();
  const { rerender, unmount } = renderHook(
    (aoOcultar: () => void) => useVisibilidade({ aoOcultar, aoMostrar: () => {} }),
    { initialProps: antigo },
  );
  rerender(novo);
  mudarVisibilidade("hidden");
  expect(antigo).not.toHaveBeenCalled();
  expect(novo).toHaveBeenCalledTimes(1);
  unmount();
  mudarVisibilidade("hidden");
  transicao("pagehide", false);
  expect(novo).toHaveBeenCalledTimes(1);
});
