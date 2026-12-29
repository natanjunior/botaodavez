import { afterEach, expect, test, vi } from "vitest";
import { relogioMonotonico } from "./relogio.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

test("anda só pelo performance.now falso", () => {
  let monotonico = 1000;
  let parede = 1_700_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => parede);
  const agora = relogioMonotonico({ origem: 1_700_000_000_000, agora: () => monotonico });
  const antes = agora();
  monotonico = 1500;
  parede -= 3_600_000; // o relógio do sistema volta 1 h
  expect(agora() - antes).toBe(500);
  expect(antes).toBe(1_700_000_000_000 + 1000);
});

test("o padrão fica perto do relógio de parede", () => {
  expect(Math.abs(relogioMonotonico()() - Date.now())).toBeLessThan(1000);
});
