import { expect, test } from "@playwright/test";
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

for (const variacao of ["A", "B", "C", "D"]) {
  const amostra = `#botao [data-amostra="${variacao}"]`;

  test(`botão ${variacao}: inteiro nos oito estados em 320 × 640`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await abrir(page);
    const medidas = await page.locator(`${amostra} [data-estado]`).evaluateAll((itens) => {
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
          letra: Number.parseFloat(getComputedStyle(tampa).fontSize) >= 24,
        };
      });
    });
    expect(medidas).toEqual(
      ESTADOS.map((estado) => ({
        estado,
        largo: true,
        naTela: true,
        redonda: variacao !== "A",
        dentro: true,
        letra: true,
      })),
    );
  });

  test(`CEN-27 · botão ${variacao}: verde sem transição, moldura parada e amarelo que pulsa`, async ({
    page,
  }) => {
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

  test(`botão ${variacao}: joga uma rodada e mostra o tempo`, async ({ page }) => {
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
}
