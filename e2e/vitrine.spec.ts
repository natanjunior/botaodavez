import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { abrir, VITRINE } from "./apoio";

// Só cores e caixas em px de CSS: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });

const BEGE_CLARO = "rgb(207, 199, 185)";
const BEGE_AMARELADO = "rgb(191, 170, 136)";
const CHUMBO = "rgb(44, 46, 50)";

const LETRA_DOBRADA = "html { font-size: 32px }";

const corDeFundo = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("nada vaza para o lado em 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  const largura = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await largura()).toBeLessThanOrEqual(320);
  await page.addStyleTag({ content: LETRA_DOBRADA });
  expect(await largura(), "letra em 200%").toBeLessThanOrEqual(320);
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

// Um teste por tema: cada análise da página inteira leva uns 18 s no WebKit com a suíte rodando.
for (const colorScheme of ["light", "dark"] as const) {
  test(`sem erro de acessibilidade nos dois beges, tema ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme });
    for (const bege of ["claro", "amarelado"]) {
      await abrir(page);
      await page.getByRole("combobox", { name: "Bege" }).selectOption(bege);
      // As teclas marcadas ficam pressionadas e com ícone: entram na conferência.
      await page.getByRole("button", { name: "Aprovo" }).first().click();
      await page.getByRole("button", { name: "Ajustar" }).last().click();
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      const resumo = violations.map(
        (v) => `${bege} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
      );
      expect(resumo).toEqual([]);
    }
  });
}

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
  await abrir(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const bege of ["claro", "amarelado"]) {
      await page.getByRole("combobox", { name: "Bege" }).selectOption(bege);
      const corpos = await page.locator("#material [data-corpo]").evaluateAll((els) =>
        els.map((el) => {
          const { backgroundColor, color } = getComputedStyle(el);
          return [el.getAttribute("data-corpo"), backgroundColor, color];
        }),
      );
      expect(corpos, `${colorScheme}, ${bege}`).toEqual(CORPOS);
      // Na comparação do bege, dentro de uma página com outro data-bege e outro tema.
      const pecas = await page.locator("#bege [data-corpo]").evaluateAll((els) =>
        els.map((el) => {
          const cor = (seletor: string) =>
            getComputedStyle(el.querySelector(seletor) ?? el).backgroundColor;
          return [
            el.getAttribute("data-corpo"),
            getComputedStyle(el).backgroundColor,
            cor(".bloco"),
            cor("input"),
          ];
        }),
      );
      expect(pecas, `${colorScheme}, ${bege}`).toEqual([
        ["claro", BEGE_CLARO, "rgb(221, 214, 202)", "rgb(239, 234, 225)"],
        ["amarelado", BEGE_AMARELADO, "rgb(205, 185, 153)", "rgb(233, 220, 196)"],
      ]);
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

test("a barra só acompanha a rolagem em tela larga, para não cobrir o foco", async ({ page }) => {
  await abrir(page);
  const barra = page.locator(".vt-barra");
  for (const [width, posicao] of [
    [320, "static"],
    [390, "static"],
    [1440, "sticky"],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await expect(barra).toHaveCSS("position", posicao);
  }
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

for (const width of [390, 320])
  test(`texto em 200% não corta em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await abrir(page);
    await page.addStyleTag({ content: LETRA_DOBRADA });
    const cortados = await page
      .locator(
        ".tecla, .tecla-tampa, .campo-entrada, .codigo, .codigo-casa, .ajuste, select, textarea, " +
          ".acao-estado, .acao-etiqueta, .campo-rotulo, .display-rotulo, .divisao-rotulo, .bloco-titulo, " +
          ".linha-rotulo, .sinal, .luz, .aviso, .mensagem, .bloco",
      )
      .evaluateAll((els) =>
        els
          .filter((el) => el.clientWidth > 0)
          .filter(
            (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
          )
          .map(
            (el) =>
              `${el.closest("section[id]")?.id} ${el.className || el.tagName} "${el.textContent}" ` +
              `${el.scrollWidth}/${el.clientWidth} ${el.scrollHeight}/${el.clientHeight}`,
          ),
      );
    expect(cortados).toEqual([]);
    // O vidro esconde o que passa dele: cada parte da linha precisa estar inteira lá dentro.
    const foraDoVidro = await page
      .locator(".display-item > *, .lista-apoio > *, .lista-figura > *")
      .evaluateAll((els) =>
        els
          .filter((el) => el.getClientRects().length > 0)
          .filter((el) => {
            const vidro = el.closest(".display-vidro")?.getBoundingClientRect();
            const { left, right, top, bottom, width } = el.getBoundingClientRect();
            return (
              !vidro ||
              width === 0 ||
              left < vidro.left - 0.5 ||
              right > vidro.right + 0.5 ||
              top < vidro.top - 0.5 ||
              bottom > vidro.bottom + 0.5 ||
              el.scrollWidth > el.clientWidth + 1
            );
          })
          .map((el) => `${el.closest("section[id]")?.id} ${el.className} "${el.textContent}"`),
      );
    expect(foraDoVidro).toEqual([]);
    // O valor cresce para a esquerda, para onde não há rolagem: só a posição mostra o vazamento.
    const numeros = await page.locator(".display-janela, .ajuste > *").evaluateAll((els) =>
      els
        .filter((el) => !el.matches(".sr-only"))
        .filter((el) => {
          const fora = (el.closest(".display-vidro") ?? el.parentElement)?.getBoundingClientRect();
          const { left, right } = el.getBoundingClientRect();
          return !fora || left < fora.left - 0.5 || right > fora.right + 0.5;
        })
        .map((el) => `${el.closest("section[id]")?.id} ${el.className} "${el.textContent}"`),
    );
    expect(numeros).toEqual([]);
    const partidas = await page.locator(".mensagem-titulo").evaluateAll((els) =>
      els.flatMap((el) => {
        const texto = el.firstChild;
        if (!texto) return [];
        return [...(texto.textContent ?? "").matchAll(/\S+/g)]
          .filter(({ 0: palavra, index }) => {
            const trecho = document.createRange();
            trecho.setStart(texto, index);
            trecho.setEnd(texto, index + palavra.length);
            return trecho.getClientRects().length > 1;
          })
          .map(([palavra]) => palavra);
      }),
    );
    expect(partidas).toEqual([]);
  });

test("escolhas das comparações continuam depois de recarregar", async ({ page }) => {
  await abrir(page);
  const ESCOLHAS = [
    ["botao", "B"],
    ["bege", "amarelado"],
    ["rotulo", "dentro"],
  ] as const;
  for (const [secao, escolha] of ESCOLHAS) {
    await page
      .locator(`#${secao}`)
      .getByRole("button", { name: `Escolher ${escolha}` })
      .click();
  }
  await page.reload();
  for (const [secao, escolha] of ESCOLHAS) {
    const marcadas = page
      .locator(`#${secao}`)
      .getByRole("button", { name: /^Escolher /, pressed: true });
    await expect(marcadas).toHaveText([`Escolher ${escolha}`]);
  }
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
