import { expect, type Locator, test } from "@playwright/test";
import jsQR from "jsqr";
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
  const motivo = await caixa(page.locator("#teclas").getByText("Escale pelo menos 2 jogadores."));
  const botao = await caixa(travada);
  expect(motivo.y).toBeGreaterThanOrEqual(botao.y + botao.height);
});

test("tecla: pressionada continua afundada quando está travada", async ({ page }) => {
  await abrir(page);
  const descida = (nome: string) =>
    page
      .locator("#teclas")
      .getByRole("button", { name: nome, exact: true })
      .evaluate((el) => {
        const tampa = el.querySelector(".tecla-tampa");
        if (!tampa) throw new Error("sem tampa");
        return tampa.getBoundingClientRect().y - el.getBoundingClientRect().y;
      });
  const solta = await descida("JOGAR AGORA");
  expect(await descida("SOM")).toBeGreaterThan(solta + 1);
  expect(await descida("MÚSICA")).toBeCloseTo(await descida("SOM"), 1);
});

test("tecla: Enter no campo não tira o foco dele, e o toque foca a tecla", async ({
  page,
  hasTouch,
}) => {
  await abrir(page);
  // A vitrine não tem formulário: liga as teclas de verdade a um, pelo atributo form.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<form id="livre"><input aria-label="Campo livre"></form>' +
        '<form id="travado"><input aria-label="Campo travado"></form>',
    );
    for (const form of document.querySelectorAll("form")) {
      form.addEventListener("submit", (evento) => {
        evento.preventDefault();
        form.dataset.enviado = "sim";
      });
    }
  });
  const teclas = page.locator("#teclas");
  for (const [form, tecla, enviado] of [
    ["livre", teclas.getByRole("button", { name: "SAIR" }).first(), "sim"],
    ["travado", teclas.getByRole("button", { name: "JOGAR AGORA" }), null],
  ] as const) {
    await tecla.evaluate((el, id) => {
      el.setAttribute("type", "submit");
      el.setAttribute("form", id);
    }, form);
    const campo = page.getByRole("textbox", { name: `Campo ${form}` });
    await campo.focus();
    await campo.press("Enter");
    await expect(campo).toBeFocused();
    expect(await page.locator(`#${form}`).getAttribute("data-enviado")).toBe(enviado);
    // Sem force, o Playwright esperaria a tecla com aria-disabled destravar.
    const force = enviado === null;
    if (hasTouch) await tecla.tap({ force });
    else await tecla.click({ force });
    await expect(tecla).toBeFocused();
  }
});

test("divisão: rótulo no meio da linha de cima", async ({ page }) => {
  await abrir(page);
  const divisoes = page.locator("#estrutura fieldset");
  expect(await divisoes.count()).toBeGreaterThan(0);
  for (const divisao of await divisoes.all()) {
    const grupo = await caixa(divisao);
    const legenda = await caixa(divisao.locator("legend"));
    const meio = (c: typeof grupo) => c.x + c.width / 2;
    expect(Math.abs(meio(legenda) - meio(grupo))).toBeLessThanOrEqual(1);
    // Sobre a linha, e não dentro da caixa: o navegador passa a borda pelo meio da legenda.
    expect(Math.abs(legenda.y - grupo.y)).toBeLessThanOrEqual(1);
    expect(legenda.width).toBeLessThan(grupo.width - 16);
  }
});

test("luz: ligar e desligar não muda o tamanho", async ({ page }) => {
  await abrir(page);
  const exemplo = page.locator('#estrutura [data-amostra="luz"]');
  const luz = exemplo.locator(".luz");
  const { width, height } = await caixa(luz);
  await exemplo.getByRole("button", { name: "DESLIGAR" }).click();
  await expect(exemplo.getByRole("button", { name: "LIGAR", exact: true })).toBeVisible();
  expect(await caixa(luz)).toMatchObject({ width, height });
});

test("display: vidro na altura da grade, e o valor não muda o tamanho", async ({ page }) => {
  await abrir(page);
  // Os três com valor e, na mesma ordem, os três vazios.
  const vidros = page.locator("#displays .vt-fileira .display-vidro");
  await expect(vidros).toHaveCount(6);
  for (const vidro of await vidros.all()) {
    expect(Math.abs((await caixa(vidro)).height - 56)).toBeLessThanOrEqual(0.5);
  }
  for (let i = 0; i < 3; i++) {
    const [cheio, vazio] = [await caixa(vidros.nth(i)), await caixa(vidros.nth(i + 3))];
    expect(Math.abs(cheio.width - vazio.width), `display ${i + 1}`).toBeLessThanOrEqual(0.5);
  }
});

test("qr: a câmera lê o endereço nos dois temas", async ({ page }) => {
  await abrir(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    // Um ponto por px de CSS: em 3x seriam milhões de números entre o navegador e o teste.
    const foto = await page
      .getByRole("img", { name: "QR code para entrar no jogo" })
      .screenshot({ scale: "css" });
    const { pixels, largura, altura } = await page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
      const imagem = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const tela = document.createElement("canvas");
      tela.width = imagem.width;
      tela.height = imagem.height;
      const contexto = tela.getContext("2d");
      if (!contexto) throw new Error("sem canvas");
      contexto.drawImage(imagem, 0, 0);
      const { data } = contexto.getImageData(0, 0, tela.width, tela.height);
      return { pixels: Array.from(data), largura: tela.width, altura: tela.height };
    }, foto.toString("base64"));
    const lido = jsQR(Uint8ClampedArray.from(pixels), largura, altura);
    expect(lido?.data, colorScheme).toBe("https://exemplo.invalid/K7M4Q");
  }
});
