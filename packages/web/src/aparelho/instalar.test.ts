import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { __zerarInstalar, plataformaDeInstalar, useInstalar } from "./instalar.ts";

/** Os UAs do "iPhone 14" e do "Pixel 7" do Playwright, e o Chrome no iPhone. */
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const DIA_MS = 24 * 60 * 60 * 1000;
const AGORA = new Date("2026-12-25T20:00:00Z").getTime();

function plataforma(p: Partial<Parameters<typeof plataformaDeInstalar>[0]> = {}) {
  return plataformaDeInstalar({
    userAgent: ANDROID,
    maxTouchPoints: 5,
    standalone: false,
    temPrompt: false,
    ...p,
  });
}

/** O `beforeinstallprompt` de mentira: o jsdom não tem. */
function oferecer(outcome: "accepted" | "dismissed" = "accepted") {
  const prompt = vi.fn(async () => ({ outcome }));
  const evento = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
  act(() => {
    window.dispatchEvent(evento);
  });
  return { evento, prompt };
}

beforeEach(() => {
  localStorage.clear();
  __zerarInstalar();
});

test("standalone nunca mostra", () => {
  expect(plataforma({ standalone: true, temPrompt: true })).toBeNull();
  expect(plataforma({ standalone: true, userAgent: IPHONE })).toBeNull();
});

test("com prompt guardado é prompt", () => {
  expect(plataforma({ temPrompt: true })).toBe("prompt");
});

test("Safari do iPhone é iphone", () => {
  expect(plataforma({ userAgent: IPHONE })).toBe("iphone");
});

test("iPad que se diz Mac é iphone", () => {
  expect(plataforma({ userAgent: MAC, maxTouchPoints: 5 })).toBe("iphone");
});

test("Chrome do iPhone não mostra", () => {
  expect(plataforma({ userAgent: IPHONE_CHROME })).toBeNull();
});

test("desktop sem prompt não mostra", () => {
  expect(plataforma({ userAgent: MAC, maxTouchPoints: 0 })).toBeNull();
  expect(plataforma()).toBeNull();
});

test("guarda o beforeinstallprompt (sem o aviso do navegador) para a tela que montar depois", () => {
  const { evento } = oferecer();
  expect(evento.defaultPrevented).toBe(true);
  const { result } = renderHook(() => useInstalar());
  expect(result.current.plataforma).toBe("prompt");
});

test("appinstalled some com a tecla", () => {
  oferecer();
  const { result } = renderHook(() => useInstalar());
  act(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(result.current.plataforma).toBeNull();
});

test("instalar usa o prompt uma vez só; aceito não grava recusa", async () => {
  const { prompt } = oferecer("accepted");
  const { result } = renderHook(() => useInstalar());
  await act(async () => {
    await Promise.all([result.current.instalar(), result.current.instalar()]);
  });
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(result.current.plataforma).toBeNull();
  expect(localStorage.getItem("bdv:instalar")).toBeNull();
});

test("recusado há menos de 30 dias não mostra, há 31 mostra", () => {
  vi.spyOn(Date, "now").mockReturnValue(AGORA);
  oferecer();
  localStorage.setItem("bdv:instalar", String(AGORA - 29 * DIA_MS));
  expect(renderHook(() => useInstalar()).result.current.plataforma).toBeNull();
  localStorage.setItem("bdv:instalar", String(AGORA - 31 * DIA_MS));
  expect(renderHook(() => useInstalar()).result.current.plataforma).toBe("prompt");
  vi.restoreAllMocks();
});
