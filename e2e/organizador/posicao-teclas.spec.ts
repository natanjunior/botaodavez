/**
 * As teclas da RODADA da mesa (spec R2 §6.5): o JOGAR sozinho na largura toda, o motivo colado
 * embaixo, e nada de a página rolar enquanto se escala. Os dois avisos ficam em testes separados,
 * cada um com a sua página, para não somar dois `routeWebSocket` sobre o mesmo `/ws/`.
 */
import { expect, type Page } from "@playwright/test";
import { entrarPelaMesa, jogarCom, linhaDoJogador, mesaNova, test } from "../comum/apoio-mesa.ts";
import { controlarRede } from "../comum/rede.ts";
import type { Robo } from "../comum/robo.ts";
import { tecla, titulo } from "../comum/seletores.ts";

const OITO = ["Ana", "Bia", "Caio", "Davi", "Edu", "Fabi", "Gabi", "Hugo"] as const;

type Caixa = { x: number; y: number; width: number; height: number };

async function caixa(page: Page, nome: string): Promise<Caixa> {
  const c = await tecla(page, nome).boundingBox();
  if (c === null) throw new Error(`Sem a ${nome}`);
  return c;
}

/** Iguais com 1 px de folga. */
function mesmaCaixa(a: Caixa, b: Caixa, onde: string) {
  for (const k of ["x", "y", "width", "height"] as const)
    expect(Math.abs(a[k] - b[k]), `${onde}: ${k} ${a[k]} × ${b[k]}`).toBeLessThanOrEqual(1);
}

/** A página sem rolar e a tecla inteira na janela. */
async function semRolar(page: Page, nome: string, onde: string) {
  expect(await page.evaluate(() => window.scrollY), `${onde}: scrollY`).toBe(0);
  await expect(tecla(page, nome), onde).toBeInViewport({ ratio: 1 });
}

/** As duas teclas da fileira, lado a lado e do mesmo tamanho (D-100 g). */
async function ladoALado(page: Page, um: string, dois: string, onde: string) {
  const [a, b] = [await caixa(page, um), await caixa(page, dois)];
  mesmaCaixa(b, { ...a, x: b.x }, onde);
  expect(b.x, onde).toBeGreaterThan(a.x + a.width);
}

test.describe("1366x768", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("1366x768 · escalar não rola a página, e as teclas seguem o momento", async ({ page }) => {
    test.slow();
    const codigo = await mesaNova(page);
    const robos: Robo[] = [];
    for (const nome of OITO) robos.push(await entrarPelaMesa(page, codigo, nome));
    const [ana, bia, caio] = robos as [Robo, Robo, Robo];
    // aceitar leva o foco (e a página) à linha nova: a conferência começa do topo
    await page.evaluate(() => window.scrollTo(0, 0));
    const fileira = await page.locator(".rodada-fileira").boundingBox();
    const sozinho = await caixa(page, "JOGAR");
    expect(Math.abs(sozinho.width - (fileira?.width ?? 0)), "JOGAR na largura toda").toBeLessThan(
      2,
    );
    await semRolar(page, "JOGAR", "livre");
    // o par e a lixeira ao lado do nome: uma linha por jogador
    const linha = await linhaDoJogador(page, "Ana").boundingBox();
    expect(linha?.height ?? 0, "linha do JOGADORES").toBeLessThan(90);

    // JOGAR travada com o motivo: dois escalados, um caiu
    await tecla(page, "ESCALAR Ana").click();
    await tecla(page, "ESCALAR Bia").click();
    await bia.cair();
    await expect(tecla(page, "JOGAR")).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator(".rodada-apoio")).toBeVisible();
    await semRolar(page, "JOGAR", "JOGAR travada");

    // JOGAR SEM: mais um online, a Bia ainda fora
    await tecla(page, "ESCALAR Caio").click();
    await expect(page.getByRole("button", { name: /^JOGAR SEM / })).toBeVisible();
    await semRolar(page, "JOGAR", "JOGAR SEM");

    await bia.voltar();
    await expect(tecla(page, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");
    await tecla(page, "JOGAR").click();
    await semRolar(page, "PARAR", "em andamento");
    const parar = await caixa(page, "PARAR");

    // aguardando quem caiu
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 400 });
    await caio.cair();
    await expect(page.getByRole("button", { name: /^FECHAR SEM / })).toBeVisible();
    await semRolar(page, "PARAR", "aguardando");
    mesmaCaixa(await caixa(page, "PARAR"), parar, "PARAR no início e aguardando");
    await page.getByRole("button", { name: /^FECHAR SEM / }).click();
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    await semRolar(page, "JOGAR OUTRA VEZ", "resultado");
    await ladoALado(page, "JOGAR OUTRA VEZ", "TROCAR JOGADORES", "resultado");

    // empate pendente
    await caio.voltar();
    await tecla(page, "JOGAR OUTRA VEZ").click();
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 300 });
    await caio.responder({ tipo: "naoApertou" });
    await expect(titulo(page)).toHaveText("EMPATE!");
    await semRolar(page, "DESEMPATAR", "empate");
    await ladoALado(page, "DESEMPATAR", "OS DOIS GANHAM", "empate");

    // parada
    await tecla(page, "OS DOIS GANHAM").click();
    await tecla(page, "JOGAR OUTRA VEZ").click();
    await tecla(page, "PARAR").click();
    await expect(titulo(page)).toHaveText("RODADA PARADA");
    await semRolar(page, "JOGAR OUTRA VEZ", "parada");
    await ladoALado(page, "JOGAR OUTRA VEZ", "TROCAR JOGADORES", "parada");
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
    const base = await caixa(page, "JOGAR");

    atrasada = true;
    // um retrato novo, já com a gravação atrasada
    await tecla(page, "ESCALAR Ana").click();
    await expect(page.locator(".mesa-avisos .aviso-texto")).toBeVisible();
    mesmaCaixa(await caixa(page, "JOGAR"), base, "gravação atrasada");
  });

  test("1366x768 · reconectando não empurra as teclas", async ({ page }) => {
    const rede = await controlarRede(page);
    const codigo = await mesaNova(page);
    await entrarPelaMesa(page, codigo, "Ana");
    await entrarPelaMesa(page, codigo, "Bia");
    await jogarCom(page, ["Ana", "Bia"]);
    const base = await caixa(page, "PARAR");

    await rede.cair();
    await expect(page.locator(".mesa-avisos .aviso-texto").first()).toBeVisible();
    mesmaCaixa(await caixa(page, "PARAR"), base, "reconectando");
    await rede.voltar();
  });

  test("N10 · TROCAR JOGADORES leva o foco a JOGADORES e mantém a escalação", async ({ page }) => {
    test.slow();
    const codigo = await mesaNova(page);
    const robos: Robo[] = [];
    for (const nome of OITO) robos.push(await entrarPelaMesa(page, codigo, nome));
    await jogarCom(page, OITO);
    for (const [i, robo] of robos.entries())
      await robo.responder({ tipo: "tempo", ms: 300 + i * 10 });
    await expect(titulo(page)).toHaveText("ANA VENCEU!");

    await tecla(page, "TROCAR JOGADORES").click();

    await expect(tecla(page, "JOGAR OUTRA VEZ")).toHaveCount(0);
    const jogadores = page.getByRole("heading", { level: 2, name: /^JOGADORES/ });
    await expect(jogadores).toBeFocused();
    await expect(jogadores).toBeInViewport();
    for (const nome of OITO) await expect(tecla(page, `REMOVER ${nome}`)).toBeVisible();
  });
});

test.describe("1024x768", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test("1024x768 · sidebar recolhida e teclas inteiras", async ({ page }) => {
    const codigo = await mesaNova(page);
    await expect(page.getByRole("button", { name: "Mostrar ou esconder o menu" })).toBeVisible();
    await expect(page.getByRole("button", { name: "NOVO JOGO", exact: true })).toHaveCount(0);
    const ana = await entrarPelaMesa(page, codigo, "Ana");
    const bia = await entrarPelaMesa(page, codigo, "Bia");

    const inteiras = async (onde: string, ...nomes: string[]) => {
      for (const nome of nomes) {
        await tecla(page, nome).scrollIntoViewIfNeeded();
        await expect(tecla(page, nome), onde).toBeInViewport({ ratio: 1 });
      }
    };
    await inteiras("livre", "JOGAR");
    await jogarCom(page, ["Ana", "Bia"]);
    await inteiras("rodada", "PARAR");
    await ana.responder({ tipo: "tempo", ms: 300 });
    await bia.responder({ tipo: "tempo", ms: 400 });
    await expect(titulo(page)).toHaveText("ANA VENCEU!");
    await inteiras("resultado", "JOGAR OUTRA VEZ", "TROCAR JOGADORES");
  });
});
