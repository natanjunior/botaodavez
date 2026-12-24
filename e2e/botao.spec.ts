import { expect, type Page, test } from "@playwright/test";
import { abrir } from "./apoio";

// Só caixas em px de CSS e cliques: ver leitura.spec.ts.
test.use({ deviceScaleFactor: 1 });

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

const amostra = "#botao";

// A letra do botão vem da largura dele (no mínimo 24 px), não do tamanho de letra da página:
// com o texto da página em 200%, o que se prova é que o resto não espreme nem empurra o botão.
test("inteiro nos oito estados em 320 × 640, também sem espremer com o texto da página em 200%", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await abrir(page);
  const medir = () =>
    page.locator(`${amostra} [data-estado]`).evaluateAll((itens) => {
      const barra = document.querySelector(".vt-barra");
      return itens.map((item) => {
        const botao = item.querySelector("button");
        const tampa = botao?.querySelector(".botao-rodada-tampa");
        if (!barra || !botao || !tampa) throw new Error("falta parte do botão");
        botao.scrollIntoView({ block: "end", inline: "center", behavior: "instant" });
        const b = botao.getBoundingClientRect();
        const t = tampa.getBoundingClientRect();
        // As linhas do texto, e não a caixa dele, que é mais larga do que o escrito.
        const trecho = document.createRange();
        trecho.selectNodeContents(tampa.querySelector(".botao-rodada-texto") ?? tampa);
        const simbolos = [...tampa.querySelectorAll("[data-simbolo]")];
        const caixas = [
          ...trecho.getClientRects(),
          ...simbolos.map((simbolo) => simbolo.getBoundingClientRect()),
        ];
        const redonda = getComputedStyle(tampa).borderTopLeftRadius === "50%";
        // Palavra que passa de uma linha para a outra no meio: "JÁ VAI COMEÇAR" tem de quebrar inteira.
        const texto = tampa.querySelector(".botao-rodada-texto")?.firstChild ?? null;
        const partida =
          texto !== null &&
          [...(texto.textContent ?? "").matchAll(/\S+/g)].some(({ 0: palavra, index }) => {
            const pedaco = document.createRange();
            pedaco.setStart(texto, index);
            pedaco.setEnd(texto, index + palavra.length);
            return pedaco.getClientRects().length > 1;
          });
        const [meioX, meioY] = [(t.left + t.right) / 2, (t.top + t.bottom) / 2];
        const dentro = caixas.every(({ left, right, top, bottom }) =>
          redonda
            ? [left, right].every((x) =>
                [top, bottom].every((y) => Math.hypot(x - meioX, y - meioY) <= t.width / 2),
              )
            : left >= t.left && right <= t.right && top >= t.top && bottom <= t.bottom,
        );
        return {
          estado: item.getAttribute("data-estado"),
          largo: b.width >= 200 && b.height >= 200,
          naTela:
            b.left >= 0 &&
            b.right <= innerWidth &&
            b.top >= barra.getBoundingClientRect().bottom &&
            b.bottom <= innerHeight + 0.5,
          redonda,
          dentro,
          inteira: !partida,
          letra: Number.parseFloat(getComputedStyle(tampa).fontSize) >= 24,
        };
      });
    });
  const esperado = ESTADOS.map((estado) => ({
    estado,
    largo: true,
    naTela: true,
    redonda: true,
    dentro: true,
    inteira: true,
    letra: true,
  }));
  expect(await medir()).toEqual(esperado);
  await page.addStyleTag({ content: "html { font-size: 32px }" });
  expect(await medir(), "texto da página em 200%: o botão não espreme").toEqual(esperado);
});

test("CEN-27 · verde sem transição, moldura parada e amarelo que pulsa", async ({ page }) => {
  await abrir(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const medir = () =>
    page.locator(amostra).evaluate((raiz) => {
      const parte = (estado: string, seletor: string) => {
        const el = raiz.querySelector(`[data-estado="${estado}"] ${seletor}`);
        if (!el) throw new Error(`sem ${seletor} em ${estado}`);
        return el;
      };
      const duracoes = (estado: string) =>
        [
          ...raiz.querySelectorAll(
            `[data-estado="${estado}"] button, [data-estado="${estado}"] button *`,
          ),
        ].flatMap((el) =>
          [null, "::before", "::after"].map(
            (pseudo) => getComputedStyle(el, pseudo).transitionDuration || "0s",
          ),
        );
      const animacoes = (estado: string) =>
        parte(estado, ".botao-rodada").getAnimations({ subtree: true }).length;
      return {
        verde: duracoes("verde"),
        amarelo: duracoes("amarelo"),
        apertou: duracoes("apertou"),
        pulsoAmarelo: animacoes("amarelo"),
        pulsoVerde: animacoes("verde"),
      };
    });

  const ligado = await medir();
  expect(new Set(ligado.verde)).toEqual(new Set(["0s"]));
  // Prova de que o movimento está ligado: sem isto, o "0s" do verde não diria nada.
  expect(ligado.amarelo.some((duracao) => duracao !== "0s")).toBe(true);
  expect(ligado.pulsoAmarelo).toBeGreaterThan(0);
  expect(ligado.pulsoVerde).toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduzido = await medir();
  expect(reduzido.pulsoAmarelo).toBe(0);
  // A tampa muda de lugar sem deslizar, ao apertar e ao soltar.
  expect(new Set([...reduzido.amarelo, ...reduzido.apertou])).toEqual(new Set(["0s"]));

  const verde = page.locator(`${amostra} [data-estado="verde"] button`);
  const caixas = () =>
    verde.evaluate((botao) =>
      [botao, botao.querySelector(".botao-rodada-tampa")].map((el) => {
        const { x, y, width, height } = el?.getBoundingClientRect() ?? new DOMRect();
        return { x, y, width, height };
      }),
    );
  await verde.hover();
  const [moldura, solta] = await caixas();
  await page.mouse.down();
  expect(await verde.evaluate((el) => el.matches(":active"))).toBe(true);
  const [durante, afundada] = await caixas();
  await page.mouse.up();
  expect(durante).toEqual(moldura);
  expect(afundada?.y).toBeGreaterThan((solta?.y ?? Number.NaN) + 1);
});

test("joga uma rodada e mostra o tempo", async ({ page }) => {
  await abrir(page);
  const jogo = page.locator(`${amostra} [data-jogavel]`);
  await jogo.getByRole("button", { name: "JOGAR" }).click();
  await jogo.getByRole("button", { name: "JÁ!" }).click();
  await expect(jogo.getByRole("button", { name: "VOCÊ GANHOU!" })).toBeVisible();
  const lido = await jogo.locator(".display-janela").getAttribute("aria-label");
  // Com o timeStamp em outra base, o valor estouraria para cima ou seria cortado em zero.
  const tempo = /\d,\d{3}/.exec(lido ?? "")?.[0];
  expect(tempo, `o display mostrou "${lido}"`).toBeDefined();
  const segundos = Number(tempo?.replace(",", "."));
  expect(segundos).toBeGreaterThan(0);
  expect(segundos).toBeLessThan(10);
});

test("o botão usa a largura que tem, até 420 px ou 60% da altura", async ({ page }) => {
  await abrir(page);
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [430, 932],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const medidas = await page.locator("#botao [data-jogavel]").evaluateAll((exemplos) =>
      exemplos.map((exemplo) => ({
        botao: exemplo.querySelector("button")?.getBoundingClientRect().width ?? 0,
        livre: exemplo.getBoundingClientRect().width,
      })),
    );
    for (const { botao, livre } of medidas)
      expect(botao, `${width} px`).toBeCloseTo(Math.min(livre, height * 0.6, 420), 0);
  }
});

test.describe("toque de verdade", () => {
  // Só o protocolo do Chromium põe dois dedos na tela.
  test.skip(({ browserName, hasTouch }) => browserName !== "chromium" || !hasTouch);

  type Dedo = { x: number; y: number; id: number };

  async function preparar(page: Page) {
    await abrir(page);
    const jogo = page.locator("#botao [data-jogavel]");
    const botao = jogo.locator(".botao-rodada");
    const sessao = await page.context().newCDPSession(page);
    const dedos = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Dedo[]) =>
      sessao.send("Input.dispatchTouchEvent", { type, touchPoints });
    await botao.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const caixa = await botao.boundingBox();
    if (!caixa) throw new Error("sem botão");
    const meio = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
    const comecar = () =>
      jogo.getByRole("button", { name: "JOGAR" }).evaluate((el: HTMLElement) => el.click());
    return { jogo, botao, dedos, meio, comecar, parado: { x: 20, y: caixa.y - 40, id: 1 } };
  }

  test("com um dedo parado fora do botão, o toque queima no amarelo e vale no verde", async ({
    page,
  }) => {
    const { botao, dedos, meio, comecar, parado } = await preparar(page);
    for (const [estado, depois] of [
      ["amarelo", "queimou"],
      ["verde", "venceu"],
    ] as const) {
      await comecar();
      await dedos("touchStart", [parado]);
      await expect(botao).toHaveClass(new RegExp(`botao-rodada-${estado}`));
      await dedos("touchStart", [parado, { ...meio, id: 2 }]);
      await expect(botao).toHaveClass(new RegExp(`botao-rodada-${depois}`));
      await dedos("touchEnd", []);
    }
  });

  test("arrastar no botão não rola a página no meio da rodada", async ({ page }) => {
    const { botao, dedos, meio, comecar } = await preparar(page);
    const rolagem = () => page.evaluate(() => Math.round(scrollY));
    for (const estado of ["amarelo", "verde"] as const) {
      await comecar();
      await expect(botao).toHaveClass(new RegExp(`botao-rodada-${estado}`));
      const antes = await rolagem();
      await dedos("touchStart", [{ ...meio, id: 1 }]);
      for (let i = 1; i <= 10; i++)
        await dedos("touchMove", [{ ...meio, y: meio.y - i * 15, id: 1 }]);
      await dedos("touchEnd", []);
      expect(await rolagem(), estado).toBe(antes);
    }
  });
});
