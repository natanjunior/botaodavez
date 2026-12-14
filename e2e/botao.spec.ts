import { expect, test } from "@playwright/test";
import { abrir } from "./apoio";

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
        const dentro = [...tampa.querySelectorAll("[data-simbolo], .botao-rodada-texto")].every(
          (el) => {
            const c = el.getBoundingClientRect();
            return c.left >= t.left && c.right <= t.right && c.top >= t.top && c.bottom <= t.bottom;
          },
        );
        return {
          estado: item.getAttribute("data-estado"),
          largo: b.width >= 200 && b.height >= 200,
          naTela:
            b.left >= 0 &&
            b.right <= innerWidth &&
            b.top >= barra.getBoundingClientRect().bottom &&
            b.bottom <= innerHeight + 0.5,
          dentro,
          letra: Number.parseFloat(getComputedStyle(tampa).fontSize) >= 24,
        };
      });
    });
    expect(medidas).toEqual(
      ESTADOS.map((estado) => ({ estado, largo: true, naTela: true, dentro: true, letra: true })),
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
          [".botao-rodada", ".botao-rodada-tampa", ".botao-rodada-luz", "[data-anel]"].flatMap(
            (seletor) =>
              [null, "::before", "::after"].map(
                (pseudo) =>
                  getComputedStyle(parte(estado, seletor), pseudo).transitionDuration || "0s",
              ),
          );
        const caixa = (estado: string, seletor: string) => {
          const item = parte(estado, ".botao-rodada-caixa").getBoundingClientRect();
          const { x, y, width, height } = parte(estado, seletor).getBoundingClientRect();
          // Décimos de px: cada item começa numa fração diferente da página.
          return [x - item.x, y - item.y, width, height].map((n) => Math.round(n * 10) / 10);
        };
        const animacoes = (estado: string) =>
          parte(estado, ".botao-rodada").getAnimations({ subtree: true }).length;
        return {
          verde: duracoes("verde"),
          amarelo: duracoes("amarelo"),
          botaoVerde: caixa("verde", ".botao-rodada"),
          botaoApertou: caixa("apertou", ".botao-rodada"),
          descida:
            (caixa("apertou", ".botao-rodada-tampa")[1] ?? 0) -
            (caixa("verde", ".botao-rodada-tampa")[1] ?? 0),
          pulsoAmarelo: animacoes("amarelo"),
          pulsoVerde: animacoes("verde"),
        };
      });

    const ligado = await medir();
    expect(new Set(ligado.verde)).toEqual(new Set(["0s"]));
    // Prova de que o movimento está ligado: sem isto, o "0s" do verde não diria nada.
    expect(ligado.amarelo.some((duracao) => duracao !== "0s")).toBe(true);
    expect(ligado.botaoApertou).toEqual(ligado.botaoVerde);
    expect(ligado.descida).toBeGreaterThan(1);
    expect(ligado.pulsoAmarelo).toBeGreaterThan(0);
    expect(ligado.pulsoVerde).toBe(0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    expect((await medir()).pulsoAmarelo).toBe(0);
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

test("botão: uma escolha só, que continua depois de recarregar", async ({ page }) => {
  await abrir(page);
  const escolher = (letra: string) =>
    page.locator("#botao").getByRole("button", { name: `Escolher ${letra}`, exact: true });
  await escolher("C").click();
  await escolher("B").click();
  await page.reload();
  for (const letra of ["A", "B", "C", "D"]) {
    await expect(escolher(letra)).toHaveAttribute("aria-pressed", String(letra === "B"));
  }
});
