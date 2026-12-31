import { expect, test } from "@playwright/test";
import { abrir } from "./apoio";

// Só cores e bordas: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });
test.skip(({ browserName }) => browserName !== "chromium", "só o Chromium simula forced-colors");

test("alto contraste: teclas, vidros, luz e segmentos continuam legíveis", async ({ page }) => {
  await abrir(page);
  await page.emulateMedia({ forcedColors: "active" });
  const lido = await page.evaluate(() => {
    const um = (seletor: string) => {
      const el = document.querySelector(seletor);
      if (!el) throw new Error(`sem ${seletor}`);
      return getComputedStyle(el);
    };
    const borda = (seletor: string) =>
      [...document.querySelectorAll(seletor)].every((el) => {
        const { borderTopWidth, borderTopStyle } = getComputedStyle(el);
        return Number.parseFloat(borderTopWidth) >= 1 && borderTopStyle !== "none";
      });
    const sonda = document.createElement("i");
    sonda.style.cssText = "forced-color-adjust: none; background: Highlight";
    document.body.append(sonda);
    const realce = getComputedStyle(sonda).backgroundColor;
    sonda.remove();
    return {
      realce,
      fantasma: um(".segmentos-fantasma").visibility,
      valor: um(".segmentos-valor").visibility,
      bordas: [".tecla", ".campo-entrada", ".codigo-casa", ".display-vidro"].filter(
        (seletor) => !borda(seletor),
      ),
      pressionada: um("#teclas .tecla-pressionada:enabled .tecla-tampa").backgroundColor,
      solta: um("#teclas .tecla:not(.tecla-pressionada) .tecla-tampa").backgroundColor,
      ligada: um(".luz-ligada").backgroundColor,
      desligada: um(".luz-ponto:not(.luz-ligada)").backgroundColor,
    };
  });
  expect(lido).toMatchObject({ fantasma: "hidden", valor: "visible", bordas: [] });
  expect(lido.pressionada).toBe(lido.realce);
  expect(lido.ligada).toBe(lido.realce);
  expect(lido.solta).not.toBe(lido.realce);
  expect(lido.desligada).not.toBe(lido.realce);
});
