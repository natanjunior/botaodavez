import { expect, type Locator, type Page, test } from "@playwright/test";
import { abrir } from "./apoio";

// Aqui só se medem caixas, em px de CSS. Em 3x o WebKit, que pinta sem placa de vídeo, às vezes
// para de entregar quadros por mais de 20 s com a suíte inteira rodando, e o clique espera por eles.
test.use({ deviceScaleFactor: 1 });

const LARGURAS = [320, 390, 1440] as const;
const NOME_LARGO = "W".repeat(20);

const provas = (page: Page) => page.locator('#leitura [data-amostra="prova"]');
const escolher = (page: Page, quantos: number) =>
  provas(page)
    .getByRole("button", { name: String(quantos), exact: true })
    .click();

/** Por lista e por coluna de itens: onde começa a célula em cada linha. */
const esquerdas = (listas: Locator, celula: string) =>
  listas.evaluateAll(
    (els, seletor) =>
      els.flatMap((lista) => {
        const grupos: Record<string, number[]> = {};
        for (const linha of lista.querySelectorAll(".lista-linha")) {
          const alvo = linha.querySelector(seletor);
          if (!alvo) continue;
          const coluna = Math.round(linha.getBoundingClientRect().left);
          grupos[coluna] = [...(grupos[coluna] ?? []), alvo.getBoundingClientRect().left];
        }
        return Object.values(grupos);
      }),
    celula,
  );

test("lista: 0, 1, 2 e 20 itens nos dois modos não vazam, com nome largo", async ({ page }) => {
  // Doze medições: no WebKit, sozinho, já leva uns 20 dos 30 s.
  test.slow();
  await abrir(page);
  const vidros = provas(page).locator(".display-vidro");
  for (const quantos of [0, 1, 2, 20]) {
    await escolher(page, quantos);
    await expect(vidros.getByRole("listitem")).toHaveCount(quantos * 2);
    for (const largura of LARGURAS) {
      await page.setViewportSize({ width: largura, height: 800 });
      // Numa consulta só: cada ida ao navegador custa caro no WebKit.
      const vazou = await vidros.evaluateAll((els) =>
        els.flatMap((el) => {
          const fora = el.getBoundingClientRect();
          const dentro = [...el.querySelectorAll("*")].filter((peca) => {
            // Fora da conta: o texto do leitor de tela e quem não tem caixa (display: contents).
            if (peca.classList.contains("sr-only") || !peca.getClientRects().length) return false;
            const { left, right } = peca.getBoundingClientRect();
            return left < fora.left - 1 || right > fora.right + 1;
          });
          return dentro.map((peca) => peca.getAttribute("class"));
        }),
      );
      expect(vazou, `${largura} px, ${quantos} itens`).toEqual([]);
      const pagina = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pagina).toBeLessThanOrEqual(largura);
    }
  }
});

test("lista: nome cortado com reticências e inteiro no title", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await abrir(page);
  await escolher(page, 1);
  const nome = provas(page).locator(".lista-nome");
  await expect(nome).toHaveAttribute("title", NOME_LARGO);
  await expect(nome).toHaveCSS("text-overflow", "ellipsis");
  const { visivel, inteiro } = await nome.evaluate((el) => ({
    visivel: el.clientWidth,
    inteiro: el.scrollWidth,
  }));
  expect(inteiro).toBeGreaterThan(visivel);
  expect(visivel).toBeGreaterThan(48);
});

test("lista: 20 itens usam 2 ou mais colunas em 1440 px e uma em 390 px", async ({ page }) => {
  await abrir(page);
  await escolher(page, 20);
  for (const [largura, minimo, maximo] of [
    [1440, 2, 20],
    [390, 1, 1],
  ] as const) {
    await page.setViewportSize({ width: largura, height: 900 });
    const lista = provas(page).locator(".lista-linhas");
    const colunas = (await esquerdas(lista, ".lista-nome")).length;
    expect(colunas).toBeGreaterThanOrEqual(minimo);
    expect(colunas).toBeLessThanOrEqual(maximo);
  }
});

test("lista: colunas alinhadas entre linhas", async ({ page }) => {
  await abrir(page);
  const listas = page.locator("#leitura .lista-linhas");
  expect(await listas.count()).toBeGreaterThan(4);
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    for (const celula of [".avatar", ".lista-nome", ".sinal"]) {
      const grupos = await esquerdas(listas, celula);
      expect(grupos.length).toBeGreaterThan(2);
      for (const grupo of grupos) {
        expect(Math.max(...grupo) - Math.min(...grupo), `${largura} ${celula}`).toBeLessThan(1);
      }
    }
  }
});

test("lista: linhas de mesma altura, 56 ou 72 px, com e sem detalhe", async ({ page }) => {
  await abrir(page);
  const listas = page.locator("#leitura .lista-linhas");
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    const medidas = await listas.evaluateAll((els) =>
      els.map((lista) => ({
        detalhe: lista.querySelector(".lista-detalhe") !== null,
        alturas: [...lista.querySelectorAll(".lista-linha")].map(
          (linha) => linha.getBoundingClientRect().height,
        ),
      })),
    );
    expect(new Set(medidas.map(({ detalhe }) => detalhe)).size).toBe(2);
    for (const { detalhe, alturas } of medidas) {
      // No vidro estreito, só o detalhe leva a 72. Em 1440 px, a largura de cada vidro decide.
      const alta = largura === 1440 ? (alturas[0] ?? 0) > 64 : detalhe;
      const px = alta ? 72 : 56;
      for (const altura of alturas) {
        expect(Math.abs(altura - px), `${largura} px: ${alturas}`).toBeLessThanOrEqual(0.5);
      }
    }
    const cortado = await page
      .locator("#leitura .lista-detalhe")
      .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).length);
    expect(cortado, `${largura} px`).toBe(0);
  }
});

test("lista: reconectando pisca devagar, e só sem movimento reduzido", async ({ page }) => {
  const sinais = page.locator('#leitura [data-forma="girar"]');
  const animados = () =>
    sinais.evaluateAll((els) => els.map((el) => el.getAnimations({ subtree: true }).length));
  await abrir(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const comMovimento = await animados();
  expect(comMovimento.length).toBeGreaterThan(0);
  expect(comMovimento).not.toContain(0);
  // Girar derrubava quadros no WebKit: só a opacidade muda, no máximo uma vez por segundo.
  const piscadas = await sinais.evaluateAll((els) =>
    els
      .flatMap((el) => el.getAnimations({ subtree: true }))
      .map(({ effect }) => {
        if (!(effect instanceof KeyframeEffect)) throw new Error("animação sem quadros");
        const FORA = ["offset", "computedOffset", "easing", "composite"];
        return {
          muda: [...new Set(effect.getKeyframes().flatMap((quadro) => Object.keys(quadro)))].filter(
            (nome) => !FORA.includes(nome),
          ),
          devagar: Number(effect.getComputedTiming().duration) >= 1000,
        };
      }),
  );
  for (const piscada of piscadas) expect(piscada).toEqual({ muda: ["opacity"], devagar: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(new Set(await animados())).toEqual(new Set([0]));
});

test("mensagem: título quebra a linha entre palavras, sem cortar nem vazar", async ({ page }) => {
  await abrir(page);
  const titulos = page.locator("#leitura .mensagem-titulo");
  await expect(titulos).toHaveCount(6);
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    const partidas = await titulos.evaluateAll((els) =>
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
    expect(partidas, `${largura} px`).toEqual([]);
  }
  await titulos.first().evaluate((el, nome) => {
    el.textContent = `${nome} VENCEU!`;
  }, NOME_LARGO);
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    const sobras = await titulos.evaluateAll((els) =>
      els.map((el) => el.scrollWidth - el.clientWidth),
    );
    expect(Math.max(...sobras), `${largura} px`).toBeLessThanOrEqual(0);
    await expect(titulos.first()).toHaveCSS("text-overflow", "clip");
  }
});

test("compacto: o sinal sai pelo canto e deixa o avatar à vista", async ({ page }) => {
  await abrir(page);
  for (const largura of [320, 1440]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const medidas = await page.locator("#leitura .lista-figura:has(.sinal)").evaluateAll((els) =>
      els.map((el) => {
        const avatar = el.querySelector(".avatar")?.getBoundingClientRect();
        const sinal = el.querySelector(".sinal")?.getBoundingClientRect();
        const celula = el.closest("li")?.getBoundingClientRect();
        if (!avatar || !sinal || !celula) throw new Error("falta parte da célula");
        return {
          cobreX: avatar.right - sinal.left,
          cobreY: avatar.bottom - sinal.top,
          dentro: sinal.right <= celula.right + 0.5 && sinal.bottom <= celula.bottom + 0.5,
          celula: [celula.width, celula.height].map(Math.round),
        };
      }),
    );
    expect(medidas.length).toBeGreaterThan(19);
    for (const { cobreX, cobreY, dentro, celula } of medidas) {
      expect(Math.max(cobreX, cobreY)).toBeLessThanOrEqual(10);
      expect(dentro).toBe(true);
      expect(celula).toEqual([48, 48]);
    }
  }
});
