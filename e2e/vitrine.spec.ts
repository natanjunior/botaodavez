import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

const VITRINE = "http://localhost:4174/";
const ESTADOS = [
  "espera",
  "amarelo",
  "verde",
  "apertou",
  "queimou",
  "venceu",
  "perdeu",
  "naoApertou",
];

/** Vitrine inteira na tela: fontes prontas e avatares (carregados sob demanda) desenhados. */
async function abrir(page: Page) {
  await page.goto(VITRINE);
  await expect(page.locator("img.avatar").first()).toBeVisible();
  await expect(page.locator(".avatar-neutro")).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

const cabe = (alvo: Locator) => alvo.evaluate((el) => el.scrollWidth <= el.clientWidth);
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
  await page.getByRole("button", { name: "Sortear outro" }).click();
  await page.waitForLoadState("networkidle");
  expect(enderecos).toContain(VITRINE);
  const deFora = enderecos.filter((url) => !/^(http:\/\/localhost:4174\/|data:|blob:)/.test(url));
  expect(deFora).toEqual([]);
});

test("sem erro de acessibilidade em claro e escuro", async ({ page }) => {
  // Duas análises da página inteira: no WebKit do CI passariam perto do limite de 30 s.
  test.slow();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await abrir(page);
    // As teclas marcadas têm cores próprias: entram na conferência.
    await page.getByRole("button", { name: "Aprovo" }).first().click();
    await page.getByRole("button", { name: "Ajustar" }).nth(1).click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const resumo = violations.map(
      (v) => `${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
    );
    expect(resumo).toEqual([]);
  }
});

test("joga uma rodada", async ({ page }) => {
  await abrir(page);
  for (const lugar of [page.getByTestId("jogavel"), page.locator(".vt-celular")]) {
    await lugar.getByRole("button", { name: "Jogar" }).click();
    await lugar.getByRole("button", { name: "JÁ!" }).click();
    await expect(lugar.getByRole("button", { name: "VOCÊ GANHOU!" })).toBeVisible();
    const rotulo = await lugar.locator(".display-janela").getAttribute("aria-label");
    // Se o timeStamp do toque não fosse da base do performance.now(), o valor estouraria.
    const tempo = /: (\d,\d{3})$/.exec(rotulo ?? "")?.[1];
    expect(tempo, `o display mostrou "${rotulo}"`).toBeDefined();
    const segundos = Number(tempo?.replace(",", "."));
    expect(segundos).toBeGreaterThanOrEqual(0);
    expect(segundos).toBeLessThan(10);
  }
});

test("nome de 20 letras cabe na tecla", async ({ page }) => {
  for (const width of [320, page.viewportSize()?.width ?? 390]) {
    await page.setViewportSize({ width, height: 800 });
    await abrir(page);
    expect(await cabe(page.locator(".tj-escalado")), `ESCALADO em ${width} px`).toBe(true);
    for (const nome of ["W".repeat(20), "Vó Maria 👵🏽🎉"]) {
      const tecla = page.locator("#jogador").getByRole("button", { name: nome });
      expect(await cabe(tecla), `${nome} em ${width} px`).toBe(true);
      expect(await cabe(tecla.locator(".tj-nome")), `texto de ${nome} em ${width} px`).toBe(true);
    }
  }
});

test("botão da rodada inteiro em 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  for (const estado of ESTADOS) {
    const botao = page.locator(`[data-estado="${estado}"] button`);
    const caixa = await botao.boundingBox();
    if (!caixa) throw new Error(`sem caixa: ${estado}`);
    expect(caixa.x, estado).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width, estado).toBeLessThanOrEqual(320);
    expect(caixa.width, estado).toBeGreaterThanOrEqual(200);
    expect(await cabe(botao), estado).toBe(true);
  }
});

test("CEN-59 · claro e escuro", async ({ page }) => {
  const CLARO = "rgb(228, 229, 231)";
  const ESCURO = "rgb(21, 22, 23)";
  await page.emulateMedia({ colorScheme: "light" });
  await abrir(page);
  expect(await corDeFundo(page)).toBe(CLARO);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("dark");
  expect(await corDeFundo(page)).toBe(ESCURO);

  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("combobox", { name: "Tema" }).selectOption("sistema");
  expect(await corDeFundo(page)).toBe(ESCURO);
  await page.getByRole("combobox", { name: "Tema" }).selectOption("light");
  expect(await corDeFundo(page)).toBe(CLARO);
});

test("placas clara e escura aparecem lado a lado em qualquer tema", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await abrir(page);
    await expect(page.locator('[data-tom="light"]')).toHaveCSS("color", "rgb(20, 20, 20)");
    await expect(page.locator('[data-tom="dark"]')).toHaveCSS("color", "rgb(235, 235, 235)");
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
  // Classe do Switch gerado, num elemento solto: na chave, o nosso CSS fica por cima dela.
  const fundo = () =>
    page.evaluate(() => {
      const sonda = document.createElement("i");
      sonda.className = "dark:data-[state=unchecked]:bg-input/80";
      sonda.dataset.state = "unchecked";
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

test("reduzir movimento para as animações", async ({ page }) => {
  const animacoes = (seletor: string) =>
    page.locator(seletor).evaluate((el) => el.getAnimations({ subtree: true }).length);
  const LUGARES = ['[data-estado="amarelo"]', '[data-led="reconectando"]'];

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await abrir(page);
  for (const lugar of LUGARES) expect(await animacoes(lugar), lugar).toBeGreaterThan(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrir(page);
  for (const lugar of LUGARES) expect(await animacoes(lugar), lugar).toBe(0);
});

test("CEN-27 · verde entra sem transição", async ({ page }) => {
  await abrir(page);
  await expect(page.locator('[data-estado="verde"] button')).toHaveCSS("transition-duration", "0s");
});

test("alvos de toque ≥ 44 px", async ({ page }) => {
  await abrir(page);
  // O trilho da chave é um button de 28 px, mas o alvo dela é a linha inteira (conferido abaixo).
  const alvos = page.locator("button:not([role=switch]), .chave, select, textarea");
  const baixos = await alvos.evaluateAll((els) =>
    els
      .filter((el) => el.getBoundingClientRect().height < 44)
      .map((el) => `${el.className} ${el.textContent} ${el.getBoundingClientRect().height}`),
  );
  expect(baixos).toEqual([]);

  const som = page.getByRole("switch", { name: "Som" });
  expect(await som.boundingBox()).toMatchObject({ width: 52, height: 28 });
  await expect(som).toBeChecked();
  // Ligada, a bolinha fica inteira dentro do trilho.
  const folga = await som.evaluate((trilho) => {
    const bolinha = trilho.firstElementChild?.getBoundingClientRect();
    return bolinha ? trilho.getBoundingClientRect().right - bolinha.right : Number.NaN;
  });
  expect(folga).toBeGreaterThanOrEqual(2);
  expect(folga).toBeLessThanOrEqual(6);
  await page
    .locator(".chave")
    .first()
    .click({ position: { x: 4, y: 2 } });
  await expect(som).not.toBeChecked();
});

test("a revisão continua depois de recarregar", async ({ page }) => {
  await abrir(page);
  const revisao = page.getByRole("group", { name: "Revisão: Letra dos textos" });
  const ajustar = revisao.getByRole("button", { name: "Ajustar" });
  const chakra = page.getByRole("button", { name: "Escolher Chakra Petch" });
  await ajustar.click();
  await revisao.getByLabel("Comentário").fill("<b>maior</b>");
  await chakra.click();
  await page.reload();
  await expect(ajustar).toHaveAttribute("aria-pressed", "true");
  await expect(revisao.getByLabel("Comentário")).toHaveValue("<b>maior</b>");
  await expect(chakra).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1 de 11 revisados")).toBeVisible();
});
