/**
 * O app instalável e offline (spec E6 §6.4, §6.5, §7): o manifesto, o service worker de verdade
 * (este é o único spec com `serviceWorkers: "allow"`), as rotas sem rede, a versão nova (D-85,
 * D-92, D-93) e o INSTALAR O APP (D-86).
 *
 * O SW e o offline rodam só no `celular-android` (Chromium): o WebKit do Playwright no Linux não
 * está provado com SW (spec §6.4). No `celular-iphone`, só o INSTALAR; no `desktop`, só o manifesto.
 */
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";
import {
  ATUALIZAR,
  E_O_VENCEDOR,
  INSTALAR_NO_IPHONE,
  INSTALAR_O_APP,
  NOME_PRODUTO,
  PASSO_ADICIONAR,
  PASSO_COMPARTILHAR,
  SEM_INTERNET,
  TITULO_SEM_CONEXAO,
  VERSAO_NOVA,
} from "../packages/web/src/jogador/textos.ts";
import { jogadorNaSala, prepararSonda } from "./comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  abrirSidebar,
  entrarComoOrganizador,
  linkDoTelaoE2e,
  test,
} from "./comum/apoio-mesa.ts";
import { errosDoAxe } from "./comum/axe.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "./comum/mesa.ts";
import { tecla, titulo } from "./comum/seletores.ts";

test.use({ serviceWorkers: "allow" });
test.describe.configure({ mode: "serial" });

/** Um código bem formado; o offline nem chega a perguntar ao servidor se ele existe. */
const CODIGO_QUALQUER = "K7M4Q";

/** O `sw.js` que o `preview` serve (o do último `pnpm build`). */
const SW_NO_DISCO = new URL("../packages/web/dist/sw.js", import.meta.url);

const soNoAndroid = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "celular-android", "SW só no Chromium (spec §6.4)");

/**
 * O `sw.js` no disco e o SW do navegador são de todo o `preview`: com o `--repeat-each` (ou dois
 * workers no mesmo projeto), duas cópias deste arquivo trocariam o `sw.js` uma da outra. Um
 * arquivo de trava, criado com `wx`, deixa uma cópia do `celular-android` por vez; a que morrer
 * sem soltar a trava a deixa velha, e a velha é apagada.
 */
const TRAVA = join(tmpdir(), "bdv-e2e-pwa.trava");
const TRAVA_VELHA_MS = 300_000;
let comTrava = false;

async function pegarTrava(): Promise<void> {
  for (;;) {
    try {
      closeSync(openSync(TRAVA, "wx"));
      comTrava = true;
      return;
    } catch {
      try {
        if (Date.now() - statSync(TRAVA).mtimeMs > TRAVA_VELHA_MS) unlinkSync(TRAVA);
      } catch {
        // a outra cópia acabou de soltar: tenta de novo
      }
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}

function soltarTrava(): void {
  if (!comTrava) return;
  comTrava = false;
  try {
    unlinkSync(TRAVA);
  } catch {
    // já apagada como velha
  }
}

// biome-ignore lint/correctness/noEmptyPattern: o Playwright exige a desestruturação das fixtures
test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "celular-android") return;
  // espera as outras cópias inteiras (cada uma leva perto de 30 s)
  testInfo.setTimeout(TRAVA_VELHA_MS);
  await pegarTrava();
  // uma execução que morreu no meio da versão nova deixou o sw.js trocado
  devolverSwOriginal();
});

test.afterAll(() => {
  devolverSwOriginal();
  soltarTrava();
});

/** Espera o SW ativar e recarrega: a página passa a ser controlada por ele. */
async function instalarSw(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

/** Corta a rede do contexto, recarrega e confere que quem respondeu foi o app, pelo SW. */
async function recarregarOffline(page: Page): Promise<void> {
  await page.context().setOffline(true);
  await page.reload();
  // a página de erro do navegador não tem o título do app
  expect(await page.title()).toBe(NOME_PRODUTO);
}

const avisoVersaoNova = (page: Page) => page.locator(".aviso-texto", { hasText: VERSAO_NOVA });

test("o manifesto tem nome, ícones 192 e 512, maskable e standalone", async ({ page }) => {
  const resposta = await page.request.get("/manifest.webmanifest");
  expect(resposta.status()).toBe(200);
  const manifesto = (await resposta.json()) as {
    name: string;
    short_name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifesto.name).toBe(NOME_PRODUTO);
  expect(manifesto.short_name).toBe(NOME_PRODUTO);
  expect(manifesto.display).toBe("standalone");
  expect(manifesto.start_url).toBe("/");
  const tamanhos = manifesto.icons.map((i) => i.sizes);
  expect(tamanhos).toContain("192x192");
  expect(tamanhos).toContain("512x512");
  expect(manifesto.icons.some((i) => i.purpose === "maskable")).toBe(true);
  // os ícones existem de verdade
  for (const icone of manifesto.icons) {
    expect((await page.request.get(`/${icone.src}`)).status()).toBe(200);
  }
});

test.describe("SW e offline", () => {
  // biome-ignore lint/correctness/noEmptyPattern: o Playwright exige a desestruturação das fixtures
  test.beforeEach(({}, testInfo) => soNoAndroid(testInfo));

  test("o SW instala e controla a página", async ({ page }) => {
    await page.goto("/");
    // o `ready` resolve já no `activating`: o `activated` vem logo depois
    await expect
      .poll(() =>
        page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.active?.state ?? null)),
      )
      .toBe("activated");
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  });

  test("offline, /K7M4Q abre a T11", async ({ page }) => {
    await page.goto(`/${CODIGO_QUALQUER}`);
    await instalarSw(page);
    await recarregarOffline(page);
    await expect(titulo(page)).toHaveText(TITULO_SEM_CONEXAO);
  });

  test("offline, /mesa com sessão abre a mesa e MEUS JOGOS oferece TENTAR DE NOVO", async ({
    page,
  }) => {
    await entrarComoOrganizador(page);
    await instalarSw(page);
    await recarregarOffline(page);
    // a página abre do service worker; sem a lista, a sidebar diz e oferece ler de novo (R1 §7.5)
    await expect(page.getByText("Escolha um jogo ou crie um novo.", { exact: true })).toBeVisible();
    await abrirSidebar(page);
    await expect(page.getByRole("button", { name: "TENTAR DE NOVO", exact: true })).toBeVisible();
  });

  test("offline, /mesa/K7M4Q com sessão abre a T11", async ({ page }) => {
    await entrarComoOrganizador(page);
    // um jogo de verdade: online, a mesa abre antes de a rede cair
    const codigo = await criarJogoE2e();
    await abrirMesaNaPagina(page, codigo);
    await instalarSw(page);
    await recarregarOffline(page);
    await expect(titulo(page)).toHaveText(TITULO_SEM_CONEXAO);
  });

  test("offline, o telão abre a T11", async ({ page }) => {
    const codigo = await criarJogoE2e();
    await page.goto(await linkDoTelaoE2e(codigo));
    await instalarSw(page);
    await recarregarOffline(page);
    await expect(titulo(page)).toHaveText(TITULO_SEM_CONEXAO);
  });

  test("offline, / mostra Sem internet e ENTRAR travada", async ({ page }) => {
    await page.goto("/");
    await instalarSw(page);
    await recarregarOffline(page);
    await expect(page.locator(".aviso-texto", { hasText: SEM_INTERNET })).toBeVisible();
    await page.getByRole("textbox", { name: "Código do jogo" }).fill(CODIGO_QUALQUER);
    const entrar = tecla(page, "ENTRAR");
    await expect(entrar).toHaveAttribute("aria-disabled", "true");
    await expect(entrar).toHaveAccessibleDescription(SEM_INTERNET);
  });

  test("um pedido a /api/jogos com o SW ativo vai à rede", async ({ page, context }) => {
    await page.goto("/");
    await instalarSw(page);
    const pedidos: { daPagina: boolean; doSw: boolean | null; status: number | null }[] = [];
    context.on("request", (pedido) => {
      if (new URL(pedido.url()).pathname !== "/api/jogos") return;
      const registro = { daPagina: pedido.serviceWorker() === null, doSw: null, status: null } as {
        daPagina: boolean;
        doSw: boolean | null;
        status: number | null;
      };
      pedidos.push(registro);
      void pedido.response().then((r) => {
        registro.doSw = r?.fromServiceWorker() ?? null;
        registro.status = r?.status() ?? null;
      });
    });
    // sem JWT: quem responde 401 é o servidor do e2e, nunca um cache
    const status = await page.evaluate(() => fetch("/api/jogos").then((r) => r.status));
    expect(status).toBe(401);
    await expect.poll(() => pedidos.filter((p) => p.status !== null).length).toBe(1);
    expect(pedidos).toEqual([{ daPagina: true, doSw: false, status: 401 }]);
  });
});

/**
 * Versão nova simulada (D-93). O `context.route("**\/sw.js")` do plano não pega a conferência do
 * `update()` no Chromium (o pedido sai do processo do SW, fora do roteamento): a troca é no disco.
 * O `sw.js` servido ganha outra `revision` do `index.html`, de mesmo tamanho (o `sirv` do
 * `preview` lê o arquivo a cada pedido). O `index.html` aparece uma vez só no pré-cache: os ícones
 * do `includeAssets` aparecem duas, e duas `revision` para a mesma URL deixaram o SW sem offline.
 * Uma cópia do original fica ao lado (`sw.js.e2e-original`) até ele voltar, ao fim de cada teste:
 * se o processo morrer no meio, a próxima execução o devolve antes de começar.
 */
const COPIA_DO_SW = new URL("../packages/web/dist/sw.js.e2e-original", import.meta.url);
const REVISAO_DO_INDEX = /\{url:"index\.html",revision:"([0-9a-f]{32})"\}/;

function trocarSwNoDisco(): void {
  devolverSwOriginal();
  const original = readFileSync(SW_NO_DISCO, "utf8");
  const revisao = REVISAO_DO_INDEX.exec(original)?.[1];
  if (revisao === undefined) throw new Error("O dist/sw.js não tem a revision do index.html");
  writeFileSync(COPIA_DO_SW, original);
  const outra = revisao.startsWith("0") ? "f".repeat(32) : "0".repeat(32);
  writeFileSync(
    SW_NO_DISCO,
    original.replace(
      `{url:"index.html",revision:"${revisao}"}`,
      `{url:"index.html",revision:"${outra}"}`,
    ),
  );
}

/**
 * Só quem tem a trava mexe no `sw.js`: o `afterEach` roda mesmo depois do `test.skip` do
 * `beforeEach`, e o `afterAll` do topo roda em todos os projetos, em paralelo com o android.
 */
function devolverSwOriginal(): void {
  if (!comTrava) return;
  if (!existsSync(COPIA_DO_SW)) return;
  writeFileSync(SW_NO_DISCO, readFileSync(COPIA_DO_SW));
  unlinkSync(COPIA_DO_SW);
}

/** Com o SW da página instalado, publica a versão nova e espera o SW novo ficar esperando. */
async function versaoNovaEsperando(page: Page): Promise<void> {
  trocarSwNoDisco();
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
  await expect.poll(() => swEsperando(page), { timeout: 15_000 }).toBe(true);
}

const swEsperando = (page: Page) =>
  page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.waiting != null));

/** O celular (com SW) aceito na sala e controlado pelo SW. */
async function celularNaSala(
  browser: Browser,
  mesa: Mesa,
  codigo: string,
  nome: string,
): Promise<Page> {
  const celular = await jogadorNaSala(browser, mesa, codigo, nome, { serviceWorkers: "allow" });
  await instalarSw(celular);
  await expect(celular.getByText("ONLINE", { exact: true })).toBeVisible();
  return celular;
}

/** Os sockets que o teste abriu sem navegador (a mesa e os robôs), fechados ao fim dele. */
const sockets = new Set<{ fechar(): void }>();

type Robo = Awaited<ReturnType<typeof jogadorRobo>>;

/** A pausa "E O VENCEDOR É…" do telão no teste das abas: longa o bastante para conferir nela. */
const PAUSA_LONGA_MS = 4000;

async function mesaDoTeste(codigo: string): Promise<Mesa> {
  const mesa = await abrirMesa(codigo);
  sockets.add(mesa);
  return mesa;
}

/** Robôs aceitos, para a mesa ter quem escalar; só respondem quando o teste manda. */
async function robosAceitos(mesa: Mesa, codigo: string, nomes: string[]): Promise<Robo[]> {
  const robos: Robo[] = [];
  for (const nome of nomes) {
    const robo = await jogadorRobo(codigo, nome);
    sockets.add(robo);
    robos.push(robo);
    robo.pedir();
    await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
    await mesa.aceitar(nome);
  }
  return robos;
}

test.describe("versão nova", () => {
  // biome-ignore lint/correctness/noEmptyPattern: o Playwright exige a desestruturação das fixtures
  test.beforeEach(({}, testInfo) => soNoAndroid(testInfo));
  test.afterEach(() => {
    devolverSwOriginal();
    for (const s of [...sockets]) s.fechar();
    sockets.clear();
  });

  test("versão nova aparece na sala para quem não está escalado", async ({ browser }) => {
    const codigo = await criarJogoE2e();
    const mesa = await mesaDoTeste(codigo);
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    await versaoNovaEsperando(ana);
    await expect(avisoVersaoNova(ana)).toBeVisible();
    await expect(tecla(ana, ATUALIZAR)).toBeVisible();
    // CEN-58, 59 (spec §6.7): o aviso de versão nova sem erro do axe
    expect(await errosDoAxe(ana, "aviso de versão nova", { contrasteForcado: true })).toEqual([]);
  });

  test("não aparece para o escalado nem durante a rodada", async ({ browser }) => {
    const codigo = await criarJogoE2e();
    const mesa = await mesaDoTeste(codigo);
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    await robosAceitos(mesa, codigo, ["Robô"]);
    await versaoNovaEsperando(ana);
    // fora da escalação, o aviso está lá: o "não aparece" de depois não é por falta de versão nova
    await expect(avisoVersaoNova(ana)).toBeVisible();
    await mesa.escalar(["Ana", "Robô"]);
    await expect(avisoVersaoNova(ana)).toHaveCount(0);
    await mesa.jogar();
    await expect(ana.locator("button.botao-rodada")).toBeVisible();
    await expect(avisoVersaoNova(ana)).toHaveCount(0);
    expect(await swEsperando(ana)).toBe(true);
  });

  test("com o telão numa rodada em outra aba, a ATUALIZAR não aparece", async ({ browser }) => {
    const codigo = await criarJogoE2e();
    const mesa = await mesaDoTeste(codigo);
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    const robos = await robosAceitos(mesa, codigo, ["Robô 1", "Robô 2"]);
    // o telão no mesmo navegador (mesmo contexto) que o celular, com uma revelação longa: durante
    // a rodada o próprio celular já não está livre (momento.ts), e quem prova a guarda das outras
    // abas é a pausa "E O VENCEDOR É…", com o celular de volta à sala fora da escalação
    const telao = await ana.context().newPage();
    await prepararSonda(telao, { pausaRevelacaoMs: PAUSA_LONGA_MS });
    await telao.goto(await linkDoTelaoE2e(codigo));
    await expect(telao.getByText(codigo).first()).toBeVisible();
    await versaoNovaEsperando(ana);
    await expect(tecla(ana, ATUALIZAR)).toBeVisible();
    // a rodada é só dos robôs: o celular segue fora da escalação
    await mesa.escalar(["Robô 1", "Robô 2"]);
    await mesa.jogar();
    await expect(tecla(ana, ATUALIZAR)).toHaveCount(0);
    const rodadaId = mesa.retrato().rodada?.id;
    if (rodadaId === undefined) throw new Error("A rodada não começou");
    robos[0]?.responder(rodadaId, { tipo: "tempo", ms: 250 });
    robos[1]?.responder(rodadaId, { tipo: "naoApertou" });
    await expect(titulo(telao)).toHaveText(E_O_VENCEDOR);
    // a rodada acabou e o celular está livre, mas o telão está na revelação
    expect(mesa.retrato().rodada?.estado).toBe("fechada");
    await expect(tecla(ana, ATUALIZAR)).toHaveCount(0);
    await expect(tecla(telao, ATUALIZAR)).toHaveCount(0);
    // a revelação acaba: a ATUALIZAR volta, nas duas abas
    await expect(titulo(telao)).not.toHaveText(E_O_VENCEDOR, { timeout: PAUSA_LONGA_MS * 2 });
    await expect(tecla(ana, ATUALIZAR)).toBeVisible();
    await expect(tecla(telao, ATUALIZAR)).toBeVisible();
  });

  test("ATUALIZAR recarrega com a versão nova", async ({ page }) => {
    // soma os `controllerchange` num contador que sobrevive ao recarregar
    await page.addInitScript(() => {
      navigator.serviceWorker?.addEventListener("controllerchange", () => {
        const n = Number(sessionStorage.getItem("bdv-e2e:trocas") ?? "0");
        sessionStorage.setItem("bdv-e2e:trocas", String(n + 1));
      });
    });
    const trocas = () =>
      page.evaluate(() => Number(sessionStorage.getItem("bdv-e2e:trocas") ?? "0"));
    await page.goto("/");
    await instalarSw(page);
    await versaoNovaEsperando(page);
    await expect(avisoVersaoNova(page)).toBeVisible();
    // o `clientsClaim` da primeira instalação já pode ter subido o contador
    const antes = await trocas();
    const recarregou = page.waitForEvent("load");
    await tecla(page, ATUALIZAR).click();
    await recarregou;
    await expect.poll(() => swEsperando(page)).toBe(false);
    // o worker que esperava assumiu: o `skipWaiting` só sai pela ATUALIZAR
    await expect.poll(trocas).toBeGreaterThan(antes);
    await expect(avisoVersaoNova(page)).toHaveCount(0);
  });
});

/** Troca o `matchMedia` para `(display-mode: standalone)` casar (o `emulateMedia` não o emula). */
async function fingirStandalone(contexto: BrowserContext | Page): Promise<void> {
  await contexto.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (consulta: string) => {
      if (!consulta.includes("display-mode: standalone")) return original(consulta);
      // um objeto à parte: o `matches` do `MediaQueryList` é só de leitura
      return {
        matches: true,
        media: consulta,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      } as MediaQueryList;
    };
  });
}

/**
 * Despacha, depois do `load`, um `beforeinstallprompt` falso que aceita a instalação, e conta em
 * `window.__bdvPrompts` as chamadas a `prompt()`.
 */
async function fingirPedidoDeInstalar(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const janela = window as Window & { __bdvPrompts?: number };
    janela.__bdvPrompts = 0;
    window.addEventListener("load", () => {
      const resposta = { outcome: "accepted" as const, platform: "web" };
      const evento = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: () => {
          janela.__bdvPrompts = (janela.__bdvPrompts ?? 0) + 1;
          return Promise.resolve(resposta);
        },
        userChoice: Promise.resolve(resposta),
      });
      window.dispatchEvent(evento);
    });
  });
}

test.describe("INSTALAR", () => {
  test("INSTALAR some em display-mode standalone", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("celular-"), "INSTALAR é do celular");
    const android = testInfo.project.name === "celular-android";
    // no Android a tecla só aparece com o pedido do navegador; no iPhone, pelo user agent
    if (android) await fingirPedidoDeInstalar(page);
    await page.goto("/");
    // fora do app instalado, a tecla está lá: o "some" de depois não é por falta de plataforma
    await expect(tecla(page, INSTALAR_O_APP)).toBeVisible();
    await fingirStandalone(page);
    await page.reload();
    await expect(page.getByRole("heading", { name: "CÓDIGO DO JOGO", exact: true })).toBeVisible();
    expect(await page.evaluate(() => matchMedia("(display-mode: standalone)").matches)).toBe(true);
    await expect(tecla(page, INSTALAR_O_APP)).toHaveCount(0);
  });

  test("no iPhone, INSTALAR O APP abre os dois passos", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "celular-iphone", "os passos são do Safari do iPhone");
    await page.goto("/");
    const instalar = tecla(page, INSTALAR_O_APP);
    await expect(instalar).toHaveAttribute("aria-expanded", "false");
    await instalar.click();
    await expect(instalar).toHaveAttribute("aria-expanded", "true");
    const bloco = page.getByRole("region", { name: INSTALAR_NO_IPHONE });
    await expect(bloco).toBeVisible();
    await expect(bloco.getByRole("listitem")).toHaveText([PASSO_COMPARTILHAR, PASSO_ADICIONAR]);
    await expect(tecla(page, "FECHAR")).toBeVisible();
    // CEN-58, 59 (spec §6.7): o bloco aberto sem erro do axe (no WebKit, só os dois esquemas)
    expect(await errosDoAxe(page, "INSTALAR no iPhone", { contrasteForcado: true })).toEqual([]);
  });

  test("no Android, o beforeinstallprompt simulado chama prompt", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "celular-android", "o pedido é do Chromium");
    await fingirPedidoDeInstalar(page);
    await page.goto("/");
    await tecla(page, INSTALAR_O_APP).click();
    await expect
      .poll(() => page.evaluate(() => (window as Window & { __bdvPrompts?: number }).__bdvPrompts))
      .toBe(1);
    // aceito, o pedido foi gasto: a tecla some
    await expect(tecla(page, INSTALAR_O_APP)).toHaveCount(0);
  });
});
