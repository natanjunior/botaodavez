import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { abrir, VITRINE } from "./apoio";

const BEGE_CLARO = "rgb(207, 199, 185)";
const BEGE_AMARELADO = "rgb(191, 170, 136)";
const CHUMBO = "rgb(44, 46, 50)";

const corDeFundo = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("nada vaza para o lado em 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // Sem isto o teste passaria com o excesso apenas escondido.
  const escondem = await page.evaluate(() =>
    [...document.querySelectorAll("html, body, #root, main, .vt-bloco, .vt-palco")]
      .filter((el) => getComputedStyle(el).overflowX !== "visible")
      .map((el) => el.className || el.tagName),
  );
  expect(escondem).toEqual([]);
});

test("não chama outro site", async ({ page }) => {
  const enderecos: string[] = [];
  page.on("request", (pedido) => enderecos.push(pedido.url()));
  await abrir(page);
  await page.getByRole("combobox", { name: "Visão" }).selectOption("protanopia");
  await page.getByRole("button", { name: "Sortear outro" }).first().click();
  await page.waitForLoadState("networkidle");
  expect(enderecos).toContain(VITRINE);
  const deFora = enderecos.filter((url) => !/^(http:\/\/localhost:4174\/|data:|blob:)/.test(url));
  expect(deFora).toEqual([]);
});

test("sem erro de acessibilidade nos dois temas e nos dois beges", async ({ page }) => {
  // Quatro análises da página inteira: no WebKit do CI passariam perto do limite de 30 s.
  test.slow();
  for (const colorScheme of ["light", "dark"] as const) {
    for (const bege of ["claro", "amarelado"]) {
      await page.emulateMedia({ colorScheme });
      await abrir(page);
      await page.getByRole("combobox", { name: "Bege" }).selectOption(bege);
      // As teclas marcadas ficam pressionadas e com ícone: entram na conferência.
      await page.getByRole("button", { name: "Aprovo" }).first().click();
      await page.getByRole("button", { name: "Ajustar" }).last().click();
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      const resumo = violations.map(
        (v) =>
          `${colorScheme} ${bege} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
      );
      expect(resumo).toEqual([]);
    }
  }
});

test("CEN-59 · claro e escuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await abrir(page);
  expect(await corDeFundo(page)).toBe(BEGE_CLARO);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  expect(await corDeFundo(page)).toBe(CHUMBO);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("combobox", { name: "Tema" }).selectOption("sistema");
  expect(await corDeFundo(page)).toBe(CHUMBO);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  expect(await corDeFundo(page)).toBe(BEGE_CLARO);
});

test("bege amarelado muda só o tema claro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await abrir(page);
  await expect(page.locator("body")).toHaveCSS("background-color", BEGE_CLARO);
  await page.getByRole("combobox", { name: "Bege" }).selectOption("amarelado");
  await expect(page.locator("body")).toHaveCSS("background-color", BEGE_AMARELADO);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", CHUMBO);
});

test("os três corpos aparecem lado a lado em qualquer tema e bege", async ({ page }) => {
  const CORPOS = [
    ["claro", BEGE_CLARO, "rgb(31, 29, 26)"],
    ["amarelado", BEGE_AMARELADO, "rgb(31, 29, 26)"],
    ["chumbo", CHUMBO, "rgb(240, 238, 233)"],
  ] as const;
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await abrir(page);
    for (const bege of ["claro", "amarelado"]) {
      await page.getByRole("combobox", { name: "Bege" }).selectOption(bege);
      for (const [corpo, fundo, tinta] of CORPOS) {
        const bloco = page.locator(`#material [data-corpo="${corpo}"]`);
        await expect(bloco).toHaveCSS("background-color", fundo);
        await expect(bloco).toHaveCSS("color", tinta);
      }
    }
  }
});

test("tema sistema devolve o data-theme que a página tinha", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  await page.getByRole("combobox", { name: "Tema" }).selectOption("sistema");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("variante dark: do Tailwind segue o sistema e o data-theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await abrir(page);
  // A Vitrine.tsx tem um elemento escondido com esta classe, para o Tailwind gerá-la.
  const fundo = () =>
    page.evaluate(() => {
      const sonda = document.createElement("i");
      sonda.className = "dark:bg-input";
      document.body.append(sonda);
      const cor = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      return cor;
    });
  const NADA = "rgba(0, 0, 0, 0)";
  expect(await fundo()).toBe(NADA);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  expect(await fundo()).not.toBe(NADA);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  expect(await fundo()).toBe(NADA);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("sistema");
  expect(await fundo()).not.toBe(NADA);
});

test("alvos de toque ≥ 44 px", async ({ page }) => {
  await abrir(page);
  const baixos = await page
    .locator("button, select, textarea, input")
    .evaluateAll((els) =>
      els
        .filter((el) => el.getBoundingClientRect().height < 44)
        .map((el) => `${el.className} ${el.textContent} ${el.getBoundingClientRect().height}`),
    );
  expect(baixos).toEqual([]);
});

test("a revisão continua depois de recarregar", async ({ page }) => {
  await abrir(page);
  const revisao = page.getByRole("group", { name: "Revisão: Material" });
  const ajustar = revisao.getByRole("button", { name: "Ajustar" });
  await ajustar.click();
  await revisao.getByLabel("Comentário").fill("<b>maior</b>");
  await page.reload();
  await expect(ajustar).toHaveAttribute("aria-pressed", "true");
  await expect(revisao.getByLabel("Comentário")).toHaveValue("<b>maior</b>");
  const secoes = await page.getByRole("group", { name: /^Revisão: / }).count();
  await expect(page.getByText(`1 de ${secoes} revisados`)).toBeVisible();
});

test("o arquivo não tem caractere que o publicador recusa", async ({ request }) => {
  const resposta = await request.get(VITRINE);
  const html = await resposta.text();
  expect(html).not.toContain("�");
  expect(html).not.toContain("\u0000");
});
