import { expect, type Locator, test } from "@playwright/test";
import { abrir } from "./apoio";

const caixa = (peca: Locator) =>
  peca.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });

test("tecla: três alturas, em todas as cores", async ({ page }) => {
  await abrir(page);
  for (const [altura, px] of [
    ["p", 44],
    ["m", 56],
    ["g", 72],
  ] as const) {
    const teclas = page.locator(`#teclas [data-amostra="cores"] .tecla-${altura}`);
    await expect(teclas).toHaveCount(5);
    for (const tecla of await teclas.all()) {
      expect(Math.abs((await caixa(tecla)).height - px)).toBeLessThanOrEqual(0.5);
    }
    const icone = await caixa(page.locator(`#teclas [data-amostra="icones"] .tecla-${altura}`));
    expect(Math.abs(icone.height - px)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(icone.width - px)).toBeLessThanOrEqual(0.5);
  }
});

test("tecla: carregar e trocar o texto não mudam o tamanho", async ({ page }) => {
  await abrir(page);
  const entrar = page.locator("#teclas").getByRole("button", { name: "ENTRAR", exact: true });
  await entrar.scrollIntoViewIfNeeded();
  const antes = await caixa(entrar);
  await entrar.click();
  await expect(entrar).toHaveAttribute("aria-busy", "true");
  expect(await caixa(entrar)).toEqual(antes);

  const troca = page.locator("#teclas").getByRole("button", { name: /^(ESCALAR|REMOVER)$/ });
  const { width, height } = await caixa(troca);
  await expect(troca).toHaveText(/ESCALAR/);
  await troca.click();
  await expect(troca).toHaveAccessibleName("REMOVER");
  expect(await caixa(troca)).toMatchObject({ width, height });
});

test("tecla: ao apertar, a tampa desce e a área de toque fica parada", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrir(page);
  const tecla = page.locator('#teclas [data-amostra="cores"] .tecla-m').first();
  const tampa = tecla.locator(".tecla-tampa");
  await tecla.hover();
  const [botaoAntes, tampaAntes] = [await caixa(tecla), await caixa(tampa)];
  await page.mouse.down();
  expect(await tecla.evaluate((el) => el.matches(":active"))).toBe(true);
  expect(await caixa(tecla)).toEqual(botaoAntes);
  expect((await caixa(tampa)).y).toBeGreaterThan(tampaAntes.y + 1);
  await page.mouse.up();
  expect(await caixa(tampa)).toEqual(tampaAntes);
});

test("tecla: travada não afunda, e o motivo fica abaixo dela", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrir(page);
  const travada = page.locator("#teclas").getByRole("button", { name: "JOGAR AGORA" });
  const tampa = travada.locator(".tecla-tampa");
  await travada.hover();
  const antes = await caixa(tampa);
  await page.mouse.down();
  expect(await caixa(tampa)).toEqual(antes);
  await page.mouse.up();
  await expect(travada).toBeFocused();
  const motivo = await caixa(page.getByText("Escale pelo menos 2 jogadores."));
  const botao = await caixa(travada);
  expect(motivo.y).toBeGreaterThanOrEqual(botao.y + botao.height);
});
