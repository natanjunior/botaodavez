/**
 * A escala do telão (spec §7.6, N13; DT-07, DT-09, DT-17; CEN-58, 59, 69): os nomes sempre na
 * área segura (5% em cada eixo), com a letra da faixa de quantidade, o chumbo na raiz mesmo com o
 * sistema em claro, e nenhum erro do axe em cada fase. A mesa e os jogadores são robôs.
 */
import { expect, type Page } from "@playwright/test";
import { prepararSonda } from "../comum/apoio-jogo.ts";
import { linkDoTelaoE2e, test } from "../comum/apoio-mesa.ts";
import { analisar } from "../comum/axe.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "../comum/mesa.ts";
import { criarRobo, type Robo } from "../comum/robo.ts";

const NOMES = [
  "Ana",
  "Pedro",
  "Maria Eduarda",
  "Caio",
  "Beatriz",
  "Enzo",
  "Gabriela",
  "Hugo",
  "Iris",
  "João Pedro",
  "Lara",
  "Miguel",
  "Natan",
  "Fernanda",
  "Otávio",
  "Paula",
  "Rafael",
  "Sofia",
  "Tiago",
  "Valentina",
  "Wagner",
  "Yasmin",
  "Zeca",
  "Alice",
  "Bruno",
  "Clara",
  "Davi",
  "Elisa",
  "Felipe",
  "Helena",
];

/** O pior caso do domínio: 30 nomes de 20 caracteres, com letras largas. O primeiro vence. */
const NOMES_LONGOS = [
  "WAGNER MOURA MMMMMMM",
  "MMMMMMMMMMMMMMMMMMMM",
  "Maximiliano Wanderle",
  "WWWWWWWWWW WWWWWWWWW",
  "Maria Eduarda Mendes",
  ...NOMES.slice(5).map((nome, i) => `${nome} ${i % 2 === 0 ? "MOURA" : "Wanderley"} Magalhães`),
].map((nome) => nome.slice(0, 20).trim().padEnd(20, "m"));

const TELAS = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
] as const;

/** O piso da letra do nome na faixa de 13 a 24 (`telao.css`, `data-faixa="ate24"`): 1,25rem. */
const PISO_ATE_24_PX = 20;
const CHUMBO = "rgb(44, 46, 50)";

let mesa: Mesa | null = null;

test.afterEach(() => {
  mesa?.fechar();
  mesa = null;
});

/** Um jogo com `n` jogadores aceitos e o telão aberto; a sonda com a pausa da revelação dada. */
async function telaoCom(page: Page, n: number, pausaRevelacaoMs = 300, nomes = NOMES) {
  const codigo = await criarJogoE2e();
  mesa = await abrirMesa(codigo);
  const robos: Robo[] = [];
  for (const nome of nomes.slice(0, n)) {
    const robo = await criarRobo(codigo, nome);
    await robo.pedir();
    await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
    await mesa.aceitar(nome);
    robos.push(robo);
  }
  await prepararSonda(page, { pausaRevelacaoMs });
  await page.goto(await linkDoTelaoE2e(codigo));
  const jogadores = page.getByRole("list", { name: "JOGADORES", exact: true });
  await expect(jogadores.getByRole("listitem")).toHaveCount(n);
  return { mesa, robos, jogadores };
}

/** Cada nome visível, dentro da área segura e da própria lista; devolve a menor letra. */
async function nomesNaAreaSegura(
  page: Page,
  n: number,
  tela: string,
  rotulo = "JOGADORES",
): Promise<number> {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("sem viewport");
  const lista = page.getByRole("list", { name: rotulo, exact: true });
  const caixa = await lista.boundingBox();
  if (caixa === null) throw new Error("a lista não está na tela");
  const nomes = lista.locator(".lista-nome");
  await expect(nomes).toHaveCount(n);
  let menor = Number.POSITIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    const nome = nomes.nth(i);
    await expect(nome, `${tela}: nome ${i + 1}`).toBeVisible();
    const b = await nome.boundingBox();
    if (b === null) throw new Error(`${tela}: nome ${i + 1} sem caixa`);
    const onde = `${tela}: ${await nome.textContent()} em ${JSON.stringify(b)}`;
    expect(b.x, onde).toBeGreaterThanOrEqual(viewport.width * 0.05 - 0.5);
    expect(b.y, onde).toBeGreaterThanOrEqual(viewport.height * 0.05 - 0.5);
    expect(b.x + b.width, onde).toBeLessThanOrEqual(viewport.width * 0.95 + 0.5);
    expect(b.y + b.height, onde).toBeLessThanOrEqual(viewport.height * 0.95 + 0.5);
    // dentro da lista: nenhum nome cortado pelo fim do vidro
    expect(b.y + b.height, onde).toBeLessThanOrEqual(caixa.y + caixa.height + 0.5);
    const tam = await nome.evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
    menor = Math.min(menor, tam);
  }
  // inteiro: nem o nome nem o que vai embaixo dele ganham reticências
  const cortados = await lista
    .locator(".lista-nome, .lista-detalhe")
    .evaluateAll((es) =>
      es
        .filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight)
        .map((e) => e.textContent),
    );
  expect(cortados, tela).toEqual([]);
  return menor;
}

test("telão em 1920x1080 e 1280x720 com 6 jogadores: nomes na área segura e herói maior que tudo", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await telaoCom(page, 6);
  for (const tela of TELAS) {
    await page.setViewportSize(tela);
    const nome = `${tela.width}x${tela.height}`;
    const menor = await nomesNaAreaSegura(page, 6, nome);
    expect(menor, nome).toBeGreaterThan(0);
    const maiorNome = await page
      .locator(".lista-nome")
      .evaluateAll((es) =>
        Math.max(...es.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
      );
    const codigo = await page
      .locator(".telao-heroi .display-janela")
      .evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
    expect(codigo, nome).toBeGreaterThan(maiorNome);
    await expect(page.locator(".telao-heroi .qr")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".telao-link")).toBeInViewport({ ratio: 1 });
  }
});

test("CEN-69 · telão com 16 jogadores em 1920x1080 e 1280x720: todos os nomes visíveis, na área segura e com a letra da faixa", async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ colorScheme: "light" });
  const { jogadores } = await telaoCom(page, 16);
  await expect(jogadores).toHaveAttribute("data-colunas", "2");
  for (const tela of TELAS) {
    await page.setViewportSize(tela);
    const nome = `${tela.width}x${tela.height}`;
    const menor = await nomesNaAreaSegura(page, 16, nome);
    expect(menor, nome).toBeGreaterThanOrEqual(PISO_ATE_24_PX);
  }
});

for (const { n, nomes, quais } of [
  { n: 6, nomes: NOMES, quais: "jogadores" },
  { n: 12, nomes: NOMES, quais: "jogadores" },
  { n: 30, nomes: NOMES, quais: "jogadores" },
  { n: 6, nomes: NOMES_LONGOS, quais: "nomes de 20 caracteres" },
  { n: 12, nomes: NOMES_LONGOS, quais: "nomes de 20 caracteres" },
  { n: 16, nomes: NOMES_LONGOS, quais: "nomes de 20 caracteres" },
  { n: 24, nomes: NOMES_LONGOS, quais: "nomes de 20 caracteres" },
  { n: 30, nomes: NOMES_LONGOS, quais: "nomes de 20 caracteres" },
]) {
  test(`${n} ${quais}: rodada, resultado e FIM com todos os nomes inteiros na área segura`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width: 1280, height: 720 });
    const { mesa, robos } = await telaoCom(page, n, 300, nomes);
    const conferir = async (fase: string, rotulo: string) => {
      for (const tela of TELAS) {
        await page.setViewportSize(tela);
        await nomesNaAreaSegura(page, n, `${tela.width}x${tela.height}, ${fase}`, rotulo);
      }
    };
    await conferir("parado", "JOGADORES");

    await mesa.escalar(nomes.slice(0, n));
    await mesa.jogar();
    await expect(page.getByText("VALENDO!", { exact: true })).toBeVisible();
    await conferir("rodada", "JOGADORES");

    for (const [i, robo] of robos.entries()) await robo.responder({ tipo: "tempo", ms: 300 + i });
    await expect(page.locator(".mensagem-titulo")).toHaveText(
      `${nomes[0]?.toUpperCase()} VENCEU!`,
      {
        ignoreCase: true,
        timeout: 15_000,
      },
    );
    await conferir("resultado", "ORDEM DE CHEGADA");

    await mesa.encerrar();
    await expect(page.locator(".mensagem-titulo")).toHaveText("FIM DE JOGO!");
    await conferir("FIM", "PLACAR");
  });
}

test("fundo chumbo com o sistema em claro, no html e no body, e theme-color chumbo", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await telaoCom(page, 1);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-corpo", "chumbo");
  expect(await html.evaluate((e) => (e as HTMLElement).style.colorScheme)).toBe("dark");
  await expect(page.locator("body")).toHaveCSS("background-color", CHUMBO);
  await expect(page.locator("main.telao")).toHaveCSS("background-color", CHUMBO);
  const cores = await page
    .locator('meta[name="theme-color"]')
    .evaluateAll((ms) => ms.map((m) => (m as HTMLMetaElement).content));
  expect(cores.length).toBeGreaterThan(0);
  for (const cor of cores) expect(cor).toBe("#2c2e32");
});

test("sair da rota do telão solta o data-corpo e o color-scheme do html", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await telaoCom(page, 1);
  await expect(page.locator("html")).toHaveAttribute("data-corpo", "chumbo");
  // na mesma aba, sem recarregar: o roteador lê a URL nova no popstate
  await page.evaluate(() => {
    history.pushState({}, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.locator("main.telao")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-corpo", "chumbo");
  expect(await page.locator("html").evaluate((e) => (e as HTMLElement).style.colorScheme)).toBe("");
  await expect(page.locator("body")).not.toHaveCSS("background-color", CHUMBO);
});

test("CEN-58, 59 · telão sem erro do axe em cada fase", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.emulateMedia({ colorScheme: "light" });
  // a pausa longa deixa o axe ler a revelação inteira
  const { mesa, robos } = await telaoCom(page, 2, 8000);
  const [ana, pedro] = robos;
  if (ana === undefined || pedro === undefined) throw new Error("faltam robôs");
  const erros: string[] = [];

  erros.push(...(await analisar(page, "esperando")));

  await mesa.escalar(["Ana", "Pedro"]);
  await mesa.jogar();
  await expect(page.getByText("VALENDO!", { exact: true })).toBeVisible();
  erros.push(...(await analisar(page, "rodada")));

  await ana.responder({ tipo: "tempo", ms: 312 });
  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(page.getByText("E O VENCEDOR É…", { exact: true })).toBeVisible();
  erros.push(...(await analisar(page, "revelação")));

  await expect(page.locator(".mensagem-titulo")).toHaveText("ANA VENCEU!", { timeout: 15_000 });
  erros.push(...(await analisar(page, "resultado")));

  await mesa.encerrar();
  await expect(page.locator(".mensagem-titulo", { hasText: "FIM DE JOGO!" })).toBeVisible();
  erros.push(...(await analisar(page, "FIM")));

  expect(erros).toEqual([]);
});
