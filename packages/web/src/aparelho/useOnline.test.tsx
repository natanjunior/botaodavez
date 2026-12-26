import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useOnline } from "./useOnline.ts";

function definirOnLine(valor: boolean) {
  Object.defineProperty(navigator, "onLine", { value: valor, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "onLine");
});

test("segue navigator.onLine e os eventos online e offline", () => {
  definirOnLine(false);
  const { result, unmount } = renderHook(() => useOnline());
  expect(result.current).toBe(false);
  act(() => {
    definirOnLine(true);
    window.dispatchEvent(new Event("online"));
  });
  expect(result.current).toBe(true);
  act(() => {
    definirOnLine(false);
    window.dispatchEvent(new Event("offline"));
  });
  expect(result.current).toBe(false);
  unmount();
});
