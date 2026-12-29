import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { abrir } from "./apoio";

// Só caixas em px de CSS e cliques: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });

/** Uma leitura só por tela: display, teclas e o que vaza em cada linha. */
const linhas = (page: Page, lista: string) =>
  page
    .locator("#montagem")
    .getByRole("list", { name: lista })
    .evaluate((ul) =>
      [...ul.children].map((li) => {
        const caixa = (el: Element) => {
          const { left, right, top, bottom, height } = el.getBoundingClientRect();
          return { left, right, top, bottom, height };
        };
        const display = li.querySelector(".display-vidro");
        if (!display) throw new Error("linha sem display");
        const bloco = li.closest(".bloco")?.getBoundingClientRect();
        return {
          display: caixa(display),
          teclas: [...li.querySelectorAll(".tecla")].map(caixa),
          temDetalhe: li.querySelector(".lista-detalhe") !== null,
          nome: [...li.querySelectorAll(".lista-nome")].map(caixa),
          sinal: [...li.querySelectorAll(".sinal")].map(caixa),
          vazam: [li, ...li.querySelectorAll("*")]
            // Quem tem display: contents não tem caixa.
            .filter((el) => el.getClientRects().length > 0)
            .filter((el) => !el.closest(".sr-only, .segmentos, svg"))
            .filter((el) => {
              const { left, right } = el.getBoundingClientRect();
              return !bloco || left < bloco.left || right > bloco.right + 0.5;
            })
            .map((el) => el.className),
        };
      }),
    );
const LISTAS = ["Jogadores", "Pedidos para entrar", "Pontos"];
const iguais = (valores: (number | undefined)[]) =>
  Math.max(...valores.map((v) => v ?? Number.NaN)) -
    Math.min(...valores.map((v) => v ?? Number.NaN)) <=
  0.5;

test("em 1440 px, display e teclas ficam na mesma linha e alinham entre linhas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrir(page);
  for (const nome of LISTAS) {
    const lidas = await linhas(page, nome);
    expect(lidas.length).toBeGreaterThan(1);
    for (const {
      display,
      teclas,
      vazam,
      temDetalhe,
      nome: [texto],
    } of lidas) {
      expect(vazam).toEqual([]);
      const meio = (display.top + display.bottom) / 2;
      if (texto && !temDetalhe)
        expect(Math.abs((texto.top + texto.bottom) / 2 - meio)).toBeLessThanOrEqual(1);
      expect(teclas).toHaveLength(2);
      for (const tecla of teclas) {
        expect(iguais([tecla.top, display.top]), nome).toBe(true);
        expect(iguais([tecla.height, display.height, 56]), nome).toBe(true);
        expect(tecla.left).toBeGreaterThan(display.right);
      }
    }
    expect(iguais(lidas.map(({ display }) => display.left))).toBe(true);
    expect(iguais(lidas.map(({ display }) => display.right))).toBe(true);
    for (const i of [0, 1]) expect(iguais(lidas.map(({ teclas }) => teclas[i]?.left))).toBe(true);
    if (nome !== "Pontos") {
      expect(iguais(lidas.map(({ sinal }) => sinal[0]?.left))).toBe(true);
    }
  }
});

test("no celular, as teclas descem para baixo do display e nada vaza", async ({ page }) => {
  await abrir(page);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const nome of LISTAS) {
      const lidas = await linhas(page, nome);
      for (const { display, teclas, vazam } of lidas) {
        expect(vazam, `${nome} em ${width} px`).toEqual([]);
        // Na linha de pontos o display é curto: em 390 px as teclas cabem ao lado dele.
        const aoLado = nome === "Pontos" && width === 390;
        for (const tecla of teclas) {
          if (aoLado) {
            expect(Math.abs(tecla.top - display.top)).toBeLessThanOrEqual(0.5);
            expect(tecla.left).toBeGreaterThan(display.right);
          } else expect(tecla.top).toBeGreaterThanOrEqual(display.bottom);
        }
        // Também em 320 px as duas teclas ficam lado a lado, sem sobrar uma sozinha embaixo.
        expect(iguais(teclas.map(({ top }) => top)), `${nome} em ${width} px`).toBe(true);
      }
    }
  }
});

/**
 * Altura dos vidros de cada lista e o que sai deles, com a lista em cada largura pedida (ou na da
 * tela). Tudo numa ida ao navegador: no WebKit, cada consulta custa caro.
 */
const alturas = (page: Page, larguras: readonly string[]) =>
  page.locator("#montagem").evaluate((secao, pedidas) => {
    const listas = [...secao.querySelectorAll<HTMLElement>(".lista-acoes")];
    return pedidas.flatMap((largura) => {
      for (const lista of listas) lista.style.width = largura;
      return listas.map((lista) => {
        const vidros = [...lista.querySelectorAll(".display-vidro")];
        const fora = vidros.flatMap((vidro) => {
          const limite = vidro.getBoundingClientRect();
          return [...vidro.querySelectorAll(".avatar, .display-item > *, .lista-apoio > *")]
            .filter((el) => {
              if (!el.getClientRects().length) return false;
              const { top, bottom, left, right } = el.getBoundingClientRect();
              return (
                top < limite.top - 0.5 ||
                bottom > limite.bottom + 0.5 ||
                left < limite.left - 0.5 ||
                right > limite.right + 0.5
              );
            })
            .map((el) => `${el.className} ${el.textContent}`);
        });
        return {
          largura,
          nome: lista.querySelector("ul")?.getAttribute("aria-label"),
          alturas: [...new Set(vidros.map((vidro) => vidro.getBoundingClientRect().height))],
          fora,
        };
      });
    });
  }, larguras);

test("todas as linhas com 72 px onde o detalhe empilha, e com 56 px no resto", async ({ page }) => {
  await abrir(page);
  // Só a lista de jogadores tem detalhe ("visto por último…").
  const esperadas = (largura: string, jogadores: number) =>
    LISTAS.map((nome) => ({
      largura,
      nome,
      alturas: [nome === "Jogadores" ? jogadores : 56],
      fora: [],
    }));
  for (const [width, altura] of [
    [320, 72],
    [390, 72],
    [820, 56],
    [1440, 56],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    expect(await alturas(page, [""]), `tela de ${width} px`).toEqual(esperadas("", altura));
  }
  // Pela largura da lista: o detalhe desempilha em 30rem, e as teclas sobem para o lado em 40rem.
  const larguras = [29, 30, 35, 39.5, 40, 45, 50, 55].map((rem) => `${rem}rem`);
  expect(await alturas(page, larguras)).toEqual(
    larguras.flatMap((largura) => esperadas(largura, largura === "29rem" ? 72 : 56)),
  );
});

test("a janela cabe em 320×640, com o campo e as duas teclas", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await page.locator("#montagem").getByRole("button", { name: "APAGAR JOGO" }).click();
  const janela = page.getByRole("alertdialog");
  await expect(janela).toContainText(
    "O jogo e as 40 rodadas saem da sua lista. Não dá para desfazer",
  );
  const medida = await janela.evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return { left, right, top, bottom, sobra: el.scrollWidth - el.clientWidth };
  });
  expect(medida.left).toBeGreaterThanOrEqual(0);
  expect(medida.top).toBeGreaterThanOrEqual(0);
  expect(medida.right).toBeLessThanOrEqual(320);
  expect(medida.bottom).toBeLessThanOrEqual(640);
  expect(medida.sobra).toBeLessThanOrEqual(0);
  for (const name of ["CANCELAR", "APAGAR"]) {
    await expect(janela.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  }
  // Enter com a confirmação travada: nada acontece, e o cursor continua no campo.
  const campo = janela.getByRole("textbox");
  await campo.fill("Natal 2025");
  await campo.press("Enter");
  await expect(janela).toBeVisible();
  await expect(campo).toBeFocused();
  await expect(campo).toHaveValue("Natal 2025");
  // Fora da janela não fecha: só CANCELAR, Esc ou confirmar.
  await page.mouse.click(160, 4);
  await expect(janela).toBeVisible();
});

test("letra do sistema em 200%: nada vaza do vidro nem da linha", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await abrir(page);
  await page.addStyleTag({ content: "html { font-size: 32px }" });
  const cortadas = await page
    .locator("#montagem")
    .locator(".linha-acao, .display-vidro, .linha-teclas, .tecla, .acao-estado, .acao-etiqueta")
    .evaluateAll((els) =>
      els
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => `${el.className} ${el.textContent}`),
    );
  expect(cortadas).toEqual([]);
});

test("letra do sistema em 200%: a janela rola até as teclas", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  await page.addStyleTag({ content: "html { font-size: 32px }" });
  await page.locator("#montagem").getByRole("button", { name: "APAGAR JOGO" }).click();
  const janela = page.getByRole("alertdialog");
  const confirmar = janela.getByRole("button", { name: "APAGAR" });
  await confirmar.scrollIntoViewIfNeeded();
  await expect(confirmar).toBeInViewport({ ratio: 1 });
  const titulo = janela.getByRole("heading");
  await titulo.scrollIntoViewIfNeeded();
  await expect(titulo).toBeInViewport({ ratio: 1 });
  const lados = await janela.evaluate((el) => [el.scrollWidth, el.clientWidth]);
  expect(lados[0]).toBeLessThanOrEqual(lados[1] ?? 0);
});

test("abre por toque e por teclado, Esc fecha e o foco volta à tecla", async ({
  page,
  hasTouch,
}) => {
  await abrir(page);
  const abre = page.locator("#montagem").getByRole("button", { name: "Tirar Zeca do jogo" });
  const janela = page.getByRole("alertdialog", { name: "Tirar Zeca do jogo?" });
  const porToque = (alvo: Locator) => (hasTouch ? alvo.tap() : alvo.click());
  const porTeclado = async (alvo: Locator) => {
    await alvo.focus();
    await page.keyboard.press("Enter");
  };
  for (const acionar of [porToque, porTeclado]) {
    await acionar(abre);
    await expect(janela.getByRole("button", { name: "CANCELAR" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(janela).toHaveCount(0);
    await expect(abre).toBeFocused();
  }
});

test("CEN-19 · tirar do jogo some com a linha, e o foco continua na lista", async ({ page }) => {
  await abrir(page);
  const lista = page.locator("#montagem").getByRole("list", { name: "Jogadores" });
  const antes = await lista.getByRole("listitem").count();
  await lista.getByRole("button", { name: "Tirar Zeca do jogo" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "TIRAR" }).click();
  await expect(lista.getByRole("listitem")).toHaveCount(antes - 1);
  // A primeira tecla da lista que sobrou.
  await expect(lista.getByRole("button", { name: "REMOVER Pedro", exact: true })).toBeFocused();
});

test("sem erro de acessibilidade com a janela aberta", async ({ page }) => {
  test.slow();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await abrir(page);
    await page.locator("#montagem").getByRole("button", { name: "APAGAR JOGO" }).click();
    const janela = page.getByRole("alertdialog");
    for (const texto of ["", "k7m4q"]) {
      await janela.getByRole("textbox").fill(texto);
      const analise = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);
      // A página atrás não muda com o tema nem com o texto: inteira só uma vez, que é lenta.
      if (colorScheme === "dark" || texto) analise.include('[role="alertdialog"]');
      const { violations } = await analise.analyze();
      expect(violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.length}`)).toEqual([]);
    }
  }
});
