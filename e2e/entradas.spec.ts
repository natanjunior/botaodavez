import { expect, type Locator, test } from "@playwright/test";
import { abrir } from "./apoio";

// Só caixas em px de CSS e cliques: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });

const caixas = (pecas: Locator) =>
  pecas.evaluateAll((els) =>
    els.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );

test("ação + estado: alternar não muda a largura nem a altura", async ({ page }) => {
  await abrir(page);
  const exemplos = page.locator('#entradas [data-amostra="acao"]');
  const medidas = exemplos.locator(".acao-estado, .tecla, .acao-etiqueta");
  for (const largura of [320, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const antes = (await caixas(medidas)).map(({ width, height }) => ({ width, height }));
    expect(antes).toHaveLength(6);
    const textos = await medidas.allInnerTexts();
    for (const tecla of await exemplos.getByRole("button").all()) await tecla.click();
    expect(await medidas.allInnerTexts()).not.toEqual(textos);
    const depois = (await caixas(medidas)).map(({ width, height }) => ({ width, height }));
    expect(depois, `${largura} px`).toEqual(antes);
  }
});

test("ação + estado: a etiqueta fica colada na tecla, com a mesma altura", async ({ page }) => {
  await abrir(page);
  for (const largura of [320, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const pares = page.locator("#entradas .acao-estado");
    const teclas = await caixas(pares.locator(".tecla"));
    const etiquetas = await caixas(pares.locator(".acao-etiqueta"));
    expect(teclas.length).toBeGreaterThan(3);
    for (const [i, tecla] of teclas.entries()) {
      const etiqueta = etiquetas[i];
      if (!etiqueta) throw new Error("tecla sem etiqueta");
      expect(Math.abs(etiqueta.x - (tecla.x + tecla.width))).toBeLessThanOrEqual(0.5);
      expect(Math.abs(etiqueta.y - tecla.y)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(etiqueta.height - tecla.height)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(tecla.height - 56)).toBeLessThanOrEqual(0.5);
    }
  }
});

test("campo, tecla e display da mesma altura alinham", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrir(page);
  const linha = page.locator('#entradas [data-amostra="linha"]');
  const pecas = await caixas(linha.locator("input, .tecla, .display-vidro, .codigo-casa"));
  // Campo de nome, tecla, − e + com o vidro no meio, cinco casas e o campo do código por cima.
  expect(pecas).toHaveLength(11);
  for (const peca of pecas) {
    expect(Math.abs(peca.height - 56)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(peca.y - (pecas[0]?.y ?? 0))).toBeLessThanOrEqual(0.5);
  }
});

test("campos: letra de 16 px ou mais, em rebaixo claro e não em display", async ({ page }) => {
  await abrir(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { letras, fundos, display } = await page.evaluate(() => {
      const sonda = document.createElement("i");
      sonda.style.background = "var(--display)";
      document.body.append(sonda);
      const cor = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      const estilos = (seletor: string) =>
        [...document.querySelectorAll(`#entradas ${seletor}`)].map((el) => getComputedStyle(el));
      return {
        letras: estilos("input").map((estilo) => Number.parseFloat(estilo.fontSize)),
        fundos: [...estilos(".campo-entrada:enabled"), ...estilos(".codigo-casa")].map(
          (estilo) => estilo.backgroundColor,
        ),
        display: cor,
      };
    });
    expect(Math.min(...letras)).toBeGreaterThanOrEqual(16);
    expect(fundos.length).toBeGreaterThan(10);
    expect(fundos).not.toContain(display);
    expect(fundos).not.toContain("rgba(0, 0, 0, 0)");
  }
});

test("opções: colunas iguais, quebram linha em 320 px e ficam numa só em 1440 px", async ({
  page,
}) => {
  await abrir(page);
  const opcoes = page.locator("#entradas").getByRole("radiogroup").first().getByRole("radio");
  const linhas = async () => new Set((await caixas(opcoes)).map(({ y }) => Math.round(y))).size;
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await linhas()).toBeGreaterThan(1);
  for (const largura of [320, 600, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const larguras = (await caixas(opcoes)).map(({ width }) => width);
    expect(Math.max(...larguras) - Math.min(...larguras), `${largura} px`).toBeLessThanOrEqual(1);
    // Iguais, mas sem virar faixas compridas no computador.
    expect(Math.max(...larguras)).toBeLessThanOrEqual(264);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await linhas()).toBe(1);
});

test("CEN-08 · código: digitar mostra nas casas, e o foco aparece na próxima", async ({ page }) => {
  await abrir(page);
  const codigo = page.locator('#entradas [data-amostra="codigo"]');
  const campo = codigo.getByRole("textbox");
  const casas = codigo.locator(".codigo-casa");
  await campo.focus();
  await campo.fill("k");
  await expect(casas.nth(1)).toHaveClass(/codigo-atual/);
  await page.keyboard.type("7 m");
  await expect(casas).toHaveText(["K", "7", "M", "", ""]);
  await expect(codigo.locator(".codigo-atual")).toHaveCount(1);
  await expect(casas.nth(3)).toHaveClass(/codigo-atual/);
  await expect(casas.nth(3)).toHaveCSS("outline-style", "solid");
  // Corrigir no meio: o cursor desenhado acompanha o de verdade.
  await page.keyboard.press("ArrowLeft");
  await expect(casas.nth(2)).toHaveClass(/codigo-atual/);
  await page.keyboard.press("Backspace");
  await expect(casas).toHaveText(["K", "M", "", "", ""]);
  await campo.blur();
  await expect(codigo.locator(".codigo-atual")).toHaveCount(0);
});

test("senha: tocar no olho mostra o texto e o cursor continua no campo", async ({
  page,
  hasTouch,
}) => {
  await abrir(page);
  const campo = page.locator("#entradas").getByLabel("Senha", { exact: true });
  await campo.focus();
  await page.keyboard.type("peru");
  const olho = page.locator("#entradas").getByRole("button", { name: "Mostrar senha" });
  if (hasTouch) await olho.tap();
  else await olho.click();
  await expect(campo).toHaveAttribute("type", "text");
  await expect(campo).toBeFocused();
  await page.keyboard.type("2026");
  await expect(campo).toHaveValue("peru2026");
});

test("letra do sistema em 200% não corta nem vaza em 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await abrir(page);
  await page.addStyleTag({ content: "html { font-size: 32px }" });
  const cortadas = await page
    .locator("#entradas")
    .locator(".tecla, .tecla-tampa, .acao-estado, .acao-etiqueta, .ajuste, .codigo, .bloco")
    .evaluateAll((els) =>
      els
        .filter(
          (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
        )
        .map((el) => `${el.className} ${el.textContent}`),
    );
  expect(cortadas).toEqual([]);
  const numeros = await page.locator("#entradas .ajuste .display-vidro").evaluateAll((els) =>
    els.map((el) => {
      const valor = el.querySelector(".segmentos-valor")?.getBoundingClientRect();
      const vidro = el.getBoundingClientRect();
      return valor !== undefined && valor.left >= vidro.left && valor.right <= vidro.right;
    }),
  );
  expect(new Set(numeros)).toEqual(new Set([true]));
});

test("código: tocar numa casa corrige aquela letra", async ({ page, hasTouch }) => {
  await abrir(page);
  const campo = page.locator("#entradas").getByRole("textbox", { name: "Completo", exact: true });
  const codigo = campo.locator("..");
  const casas = codigo.locator(".codigo-casa");
  await campo.scrollIntoViewIfNeeded();
  const tocar = async (casa: number) => {
    const [area] = await caixas(casas.nth(casa));
    if (!area) throw new Error("sem casa");
    const [x, y] = [area.x + area.width / 2, area.y + area.height / 2];
    if (hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  await tocar(1);
  await expect(casas.nth(1)).toHaveClass(/codigo-atual/);
  await page.keyboard.press("Backspace");
  await expect(campo).toHaveValue("KM4Q");
  await page.keyboard.type("x");
  await expect(campo).toHaveValue("KXM4Q");
  // Sem apagar antes: a letra nova toma o lugar da tocada, e a seguinte não some.
  await tocar(3);
  await page.keyboard.type("9");
  await expect(campo).toHaveValue("KXM9Q");
  // Depois do texto, o cursor vai para o fim dele.
  await tocar(4);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await tocar(4);
  await expect(casas.nth(3)).toHaveClass(/codigo-atual/);
  await page.keyboard.type("zz");
  await expect(campo).toHaveValue("KXMZZ");
});
