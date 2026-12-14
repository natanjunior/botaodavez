import { expect, test } from "@playwright/test";
import { abrir } from "./apoio";

// Só caixas em px de CSS: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });

test("19 rivais cabem ao lado do botão em 320 × 640", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  for (const [largura, altura] of [
    [320, 640],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width: largura, height: altura });
    const medidas = await page.locator("#encaixes [data-rivais]").evaluateAll((exemplos) =>
      exemplos.map((exemplo) => {
        const botao = exemplo.querySelector("button")?.getBoundingClientRect();
        const lista = exemplo.querySelector(".display")?.getBoundingClientRect();
        if (!botao || !lista) throw new Error("falta o botão ou a lista");
        return {
          rivais: exemplo.querySelectorAll("li").length,
          compacta: exemplo.querySelector(".lista-compacta") !== null,
          botaoInteiro: Math.min(botao.width, botao.height) >= 200,
          separados:
            botao.bottom <= lista.top ||
            lista.bottom <= botao.top ||
            botao.right <= lista.left ||
            lista.right <= botao.left,
          cabe: Math.max(botao.bottom, lista.bottom) - Math.min(botao.top, lista.top) <= 640,
        };
      }),
    );
    const bom = { botaoInteiro: true, separados: true, cabe: true };
    expect(medidas, `${largura} px`).toEqual([
      { rivais: 3, compacta: false, ...bom },
      { rivais: 19, compacta: true, ...bom },
    ]);
  }
});
