import { describe, expect, test, vi } from "vitest";
import { CREDITOS, ESTILOS_AVATAR, gerarAvatar, NOME_ESTILO } from "./estilos";

test.each(ESTILOS_AVATAR)("%s: mesma semente, mesmo desenho", async (estilo) => {
  const a = await gerarAvatar({ estilo, semente: "Ana" });
  expect(a).toMatch(/^data:image\/svg\+xml/);
  expect(await gerarAvatar({ estilo, semente: "Ana" })).toBe(a);
  expect(await gerarAvatar({ estilo, semente: "Pedro" })).not.toBe(a);
});

test("estilo que não existe mais vira bottts com a mesma semente", async () => {
  const esperado = await gerarAvatar({ estilo: "bottts", semente: "Ana" });
  expect(await gerarAvatar({ estilo: "sumiu", semente: "Ana" })).toBe(esperado);
  expect(await gerarAvatar({ estilo: "toString", semente: "Ana" })).toBe(esperado);
  expect(await gerarAvatar({ estilo: "__proto__", semente: "Ana" })).toBe(esperado);
});

test("todo estilo tem nome e crédito completos", () => {
  for (const estilo of ESTILOS_AVATAR) {
    expect(NOME_ESTILO[estilo]).toBeTruthy();
    const c = CREDITOS[estilo];
    for (const campo of Object.values(c)) expect(campo).toBeTruthy();
    expect(c.urlObra).toMatch(/^https:\/\//);
    expect(c.urlLicenca).toMatch(/^https:\/\//);
  }
});

describe("falha de importação", () => {
  test("não fica guardada: a chamada seguinte tenta de novo", async () => {
    vi.resetModules();
    let falhar = true;
    vi.doMock("@dicebear/styles/micah.json", async (original) => {
      if (falhar) throw new Error("rede caiu");
      return await original();
    });
    const { gerarAvatar: gerar } = await import("./estilos");
    await expect(gerar({ estilo: "micah", semente: "Ana" })).rejects.toThrow();
    falhar = false;
    expect(await gerar({ estilo: "micah", semente: "Ana" })).toMatch(/^data:image\/svg\+xml/);
    vi.doUnmock("@dicebear/styles/micah.json");
  });
});
