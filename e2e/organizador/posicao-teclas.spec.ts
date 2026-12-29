/**
 * As teclas da RODADA da mesa paradas (spec R1 §7.5): a fileira tem duas casas iguais, e nenhum
 * estado da rodada, aviso ou queda as mexe de lugar. Os dois avisos ficam em testes separados, cada
 * um com a sua página, para não somar dois `routeWebSocket` sobre o mesmo `/ws/`.
 */
import { expect, type Page } from "@playwright/test";
import { entrarPelaMesa, jogarCom, mesaNova, test } from "../comum/apoio-mesa.ts";
import { controlarRede } from "../comum/rede.ts";
import type { Robo } from "../comum/robo.ts";
import { tecla, titulo } from "../comum/seletores.ts";

const OITO = ["Ana", "Bia", "Caio", "Davi", "Edu", "Fabi", "Gabi", "Hugo"] as const;

type Caixa = { x: number; y: number; width: number; height: number };

const casas = (page: Page) => page.locator(".rodada-fileira > .rodada-casa");

/** Os retângulos das casas 1 e 2 pelo contêiner, com a página sem rolar. */
async function retangulos(page: Page): Promise<[Caixa, Caixa]> {
  const [um, dois] = await Promise.all([
    casas(page).nth(0).boundingBox(),
    casas(page).nth(1).boundingBox(),
  ]);
  if (um === null || dois === null) throw new Error("Sem as duas casas da fileira");
  return [um, dois];
}

/** Iguais com 1 px de folga. */
function mesmaCaixa(a: Caixa, b: Caixa, onde: string) {
  for (const k of ["x", "y", "width", "height"] as const)
    expect(Math.abs(a[k] - b[k]), `${onde}: ${k} ${a[k]} × ${b[k]}`).toBeLessThanOrEqual(1);
}

/** As duas casas inteiras na janela, sem a página rolar, iguais às de referência. */
async function conferir(page: Page, base: [Caixa, Caixa], onde: string) {
  const agora = await retangulos(page);
  mesmaCaixa(agora[0], base[0], `${onde}, casa 1`);
  mesmaCaixa(agora[1], base[1], `${onde}, casa 2`);
  expect(await page.evaluate(() => window.scrollY), `${onde}: scrollY`).toBe(0);
  const altura = page.viewportSize()?.height ?? 0;
  for (const c of agora)
    expect(c.y + c.height, `${onde}: inteira na janela`).toBeLessThanOrEqual(altura);
  // as teclas de uma linha com o mesmo tamanho
  const teclas = page.locator(".rodada-fileira > .rodada-casa:not([data-vazia]) button");
  const tamanhos = await teclas.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  for (const t of tamanhos)
    for (const u of tamanhos.filter((x) => Math.abs(x.top - t.top) <= 1)) {
      expect(Math.abs(t.w - u.w), `${onde}: largura na linha`).toBeLessThanOrEqual(1);
      expect(Math.abs(t.h - u.h), `${onde}: altura na linha`).toBeLessThanOrEqual(1);
    }
}

async function parar(page: Page) {
  const caixa = await tecla(page, "PARAR").boundingBox();
  if (caixa === null) throw new Error("Sem a PARAR");
  return caixa;
}

test.describe("1366x768", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("1366x768 · as casas não se mexem em nenhum estado", async ({ page }) => {
    test.slow();
    const codigo = await mesaNova(page);
    const robos: Robo[] = [];
    for (const nome of OITO) robos.push(await entrarPelaMesa(page, codigo, nome));
    const [ana, bia, caio] = robos as [Robo, Robo, Robo];
    const base = await retangulos(page);
    await conferir(page, base, "livre");

    // JOGAR travada com o apoio: dois escalados, um caiu
    await tecla(page, "ESCALAR Ana").click();
    await tecla(page, "ESCALAR Bia").click();
    await bia.cair();
    await expect(tecla(page, "JOGAR")).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator(".rodada-apoio")).toBeVisible();
    await conferir(page, base, "JOGAR travada");

    // JOGAR SEM: mais um online, a Bia ainda fora
    await tecla(page, "ESCALAR Caio").click();
    await expect(page.getByRole("button", { name: /^JOGAR SEM / })).toBeVisible();
    await conferir(page, base, "JOGAR SEM");

    await bia.voltar();
    await expect(tecla(page, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");
    await tecla(page, "JOGAR").click();
    await expect(tecla(page, "PARAR")).toBeVisible();
    await conferir(page, base, "em andamento");

    // aguardando quem caiu
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 400 });
    await caio.cair();
    await expect(page.getByRole("button", { name: /^FECHAR SEM / })).toBeVisible();
    await conferir(page, base, "aguardando");

    await page.getByRole("button", { name: /^FECHAR SEM / }).click();
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    await conferir(page, base, "resultado");

    // empate pendente
    await caio.voltar();
    await tecla(page, "JOGAR OUTRA VEZ").click();
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 300 });
    await caio.responder({ tipo: "naoApertou" });
    await expect(titulo(page)).toHaveText("EMPATE!");
    await expect(tecla(page, "DESEMPATAR")).toBeVisible();
    await conferir(page, base, "empate");

    // parada
    await tecla(page, "OS DOIS GANHAM").click();
    await tecla(page, "JOGAR OUTRA VEZ").click();
    await tecla(page, "PARAR").click();
    await expect(titulo(page)).toHaveText("RODADA PARADA");
    await conferir(page, base, "parada");
  });

  test("1366x768 · PARAR fica na casa 2 do início ao aguardando", async ({ page }) => {
    const codigo = await mesaNova(page);
    const ana = await entrarPelaMesa(page, codigo, "Ana");
    const bia = await entrarPelaMesa(page, codigo, "Bia");
    await jogarCom(page, ["Ana", "Bia"]);
    const noInicio = await parar(page);
    const [, casa2] = await retangulos(page);
    expect(noInicio.x).toBeGreaterThanOrEqual(casa2.x - 1);
    expect(noInicio.x + noInicio.width).toBeLessThanOrEqual(casa2.x + casa2.width + 1);

    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.cair();
    await expect(page.getByRole("button", { name: /^FECHAR SEM / })).toBeVisible();
    mesmaCaixa(await parar(page), noInicio, "PARAR no aguardando");
  });

  test("1366x768 · aviso de gravação não empurra as teclas", async ({ page }) => {
    let atrasada = false;
    await page.routeWebSocket(/\/ws\//, (pagina) => {
      const servidor = pagina.connectToServer();
      servidor.onMessage((mensagem) => {
        if (typeof mensagem !== "string" || !atrasada) return pagina.send(mensagem);
        const envelope = JSON.parse(mensagem) as { tipo: string; gravacao?: unknown };
        if (envelope.tipo === "retrato") envelope.gravacao = "atrasada";
        pagina.send(JSON.stringify(envelope));
      });
      pagina.onMessage((mensagem) => servidor.send(mensagem));
    });
    const codigo = await mesaNova(page);
    await entrarPelaMesa(page, codigo, "Ana");
    await entrarPelaMesa(page, codigo, "Bia");
    const base = await retangulos(page);

    atrasada = true;
    // um retrato novo, já com a gravação atrasada
    await tecla(page, "ESCALAR Ana").click();
    await expect(page.locator(".mesa-avisos .aviso-texto")).toBeVisible();
    await conferir(page, base, "gravação atrasada");
  });

  test("1366x768 · reconectando não empurra as teclas", async ({ page }) => {
    const rede = await controlarRede(page);
    const codigo = await mesaNova(page);
    await entrarPelaMesa(page, codigo, "Ana");
    await entrarPelaMesa(page, codigo, "Bia");
    const base = await retangulos(page);
    await jogarCom(page, ["Ana", "Bia"]);
    await conferir(page, base, "em andamento");

    await rede.cair();
    await expect(page.locator(".mesa-avisos .aviso-texto").first()).toBeVisible();
    await conferir(page, base, "reconectando");
    await rede.voltar();
  });

  test("N10 · TROCAR JOGADORES não rola e mantém a escalação", async ({ page }) => {
    test.slow();
    const codigo = await mesaNova(page);
    const robos: Robo[] = [];
    for (const nome of OITO) robos.push(await entrarPelaMesa(page, codigo, nome));
    await jogarCom(page, OITO);
    for (const [i, robo] of robos.entries())
      await robo.responder({ tipo: "tempo", ms: 300 + i * 10 });
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    const antes = await page.evaluate(() => window.scrollY);

    await tecla(page, "TROCAR JOGADORES").click();

    await expect(tecla(page, "JOGAR OUTRA VEZ")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(antes);
    for (const nome of OITO)
      await expect(tecla(page, `ESCALAR ${nome}`)).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("1024x768", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test("1024x768 · sidebar recolhida e teclas inteiras", async ({ page }) => {
    const codigo = await mesaNova(page);
    await expect(
      page.getByRole("button", { name: "Mostrar ou esconder MEUS JOGOS" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "NOVO JOGO", exact: true })).toHaveCount(0);
    const ana = await entrarPelaMesa(page, codigo, "Ana");
    const bia = await entrarPelaMesa(page, codigo, "Bia");

    const inteiras = async (onde: string) => {
      for (const i of [0, 1])
        await expect(casas(page).nth(i), `${onde}, casa ${i + 1}`).toBeInViewport({ ratio: 1 });
    };
    // a coluna JOGO vem antes, então a RODADA pode estar mais abaixo: o que vale é caber inteira
    await casas(page).first().scrollIntoViewIfNeeded();
    await inteiras("livre");
    await jogarCom(page, ["Ana", "Bia"]);
    await inteiras("rodada");
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 400 });
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    await inteiras("resultado");
  });
});
