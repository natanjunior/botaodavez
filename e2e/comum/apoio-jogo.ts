/** O que os testes do jogador repetem: sonda, entrada na sala, visibilidade e toque no botão. */
import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  test as base,
  expect,
  type Page,
} from "@playwright/test";
import type { Sonda } from "../../packages/web/src/aparelho/sonda.ts";
import { ORIGEM_E2E } from "./constantes.ts";
import type { Mesa } from "./mesa.ts";

/**
 * Se o Wake Lock de verdade responde `"ok"` no navegador do projeto (prova do `prova.spec.ts`):
 * o Chromium sem tela do Pixel 7 recusa o pedido; o WebKit do iPhone 14 aceita. Onde é `false`, o
 * CEN-60 troca o `navigator.wakeLock` por um falso que conta os pedidos.
 */
export const WAKE_LOCK_REAL: Record<string, boolean> = {
  "celular-android": false,
  "celular-iphone": true,
};

/** O corpo do `addInitScript` da sonda: o mesmo para a página e para o contexto. */
function criarSonda(pausa: number): void {
  const sonda: Sonda = {
    sons: [],
    travaTela: "solta",
    confetes: 0,
    respostas: 0,
    pausaRevelacaoMs: pausa,
  };
  window.__bdvSonda = sonda;
}

/** Cria a sonda (D-68) antes de a página carregar; a pausa da revelação sai encurtada. */
export async function prepararSonda(
  page: Page,
  { pausaRevelacaoMs = 300 }: { pausaRevelacaoMs?: number } = {},
): Promise<void> {
  await page.addInitScript(criarSonda, pausaRevelacaoMs);
}

/**
 * A sonda em toda página do contexto, também nas que o app abre (o `window.open` do ABRIR TELÃO
 * vira outra `page`, que o `page.addInitScript` não alcança). Chame antes do primeiro `goto`.
 */
export async function prepararSondaDoContexto(
  contexto: BrowserContext,
  { pausaRevelacaoMs = 300 }: { pausaRevelacaoMs?: number } = {},
): Promise<void> {
  await contexto.addInitScript(criarSonda, pausaRevelacaoMs);
}

export async function lerSonda(page: Page): Promise<Sonda> {
  const sonda = await page.evaluate(() => window.__bdvSonda);
  if (sonda === undefined) throw new Error("Sem sonda: chame prepararSonda antes do goto");
  return sonda;
}

/** Abre o jogo, escreve o nome, aperta ENTRAR e espera o aguardando. */
export async function entrarNoJogo(page: Page, codigo: string, nome: string): Promise<void> {
  await page.goto(`/${codigo}`);
  await page.getByRole("textbox", { name: "NOME" }).fill(nome);
  await page.getByRole("button", { name: "ENTRAR", exact: true }).click();
  // exato: a região viva do display repete a frase com o nome junto
  await expect(page.getByText("Aguardando o organizador aceitar…", { exact: true })).toBeVisible();
}

/** Os contextos abertos à mão: o Playwright só fecha sozinho o do fixture `page`. */
const contextos = new Set<BrowserContext>();

/** Põe um contexto aberto à mão na lista que a fixture `fecharContextos` fecha no fim do teste. */
export function registrarContexto(contexto: BrowserContext): void {
  contextos.add(contexto);
}

/**
 * O `test` dos specs do jogador: uma fixture automática fecha, ao fim de cada teste, os contextos
 * que o `paginaDoAparelho` abriu. Um `test.afterEach` no topo deste módulo só valeria para o
 * primeiro arquivo que o importa (o módulo fica em cache no processo do worker); a fixture vale
 * para todo teste que usa este `test`.
 */
export const test = base.extend<{ fecharContextos: undefined }>({
  fecharContextos: [
    // biome-ignore lint/correctness/noEmptyPattern: o Playwright exige a desestruturação das fixtures
    async ({}, use) => {
      await use(undefined);
      const abertos = [...contextos];
      contextos.clear();
      await Promise.all(abertos.map((c) => c.close()));
    },
    { auto: true },
  ],
});

/** O que um contexto aberto à mão pode trocar do aparelho do projeto. */
export type OpcoesDoAparelho = {
  /**
   * Vence o do projeto (`"block"`, `playwright.config.ts`). Um `test.use({ serviceWorkers })` não
   * chega aqui: este contexto lê o `use` do projeto, não o do arquivo. Só o `e2e/pwa.spec.ts` passa
   * `"allow"`.
   */
  serviceWorkers?: "allow" | "block";
};

/** Uma página num contexto novo, com o aparelho do projeto (e token novo, sem nada guardado). */
export async function paginaDoAparelho(
  browser: Browser,
  { serviceWorkers }: OpcoesDoAparelho = {},
): Promise<Page> {
  // `trace` e `defaultBrowserType` são do projeto, não do contexto; o `baseURL` é obrigatório,
  // senão o `page.goto("/<codigo>")` falha
  const { trace: _trace, defaultBrowserType: _tipo, ...uso } = base.info().project.use;
  const contexto = await browser.newContext({
    ...(uso as BrowserContextOptions),
    ...(serviceWorkers === undefined ? {} : { serviceWorkers }),
    baseURL: ORIGEM_E2E,
  });
  registrarContexto(contexto);
  return contexto.newPage();
}

/**
 * Um jogador num contexto novo (aparelho do projeto, token novo), aceito pela mesa e com a luz
 * ONLINE à vista. O "OFFLINE" também está no DOM (`aria-hidden`): por isso o `toBeVisible`.
 */
export async function jogadorNaSala(
  browser: Browser,
  mesa: Mesa,
  codigo: string,
  nome: string,
  opcoes: OpcoesDoAparelho = {},
): Promise<Page> {
  const page = await paginaDoAparelho(browser, opcoes);
  await prepararSonda(page);
  await entrarNoJogo(page, codigo, nome);
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
  await mesa.aceitar(nome);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  return page;
}

/** Redefine `document.visibilityState` e dispara o `visibilitychange`. */
async function visibilidade(page: Page, estado: "hidden" | "visible"): Promise<void> {
  await page.evaluate((valor) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => valor });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => valor === "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, estado);
}

export const ocultar = (page: Page) => visibilidade(page, "hidden");
export const mostrar = (page: Page) => visibilidade(page, "visible");

/** O `pointerdown` de um dedo no botão da rodada (a reação sai no `pointerdown`, não no click). */
export async function tocarBotao(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: "JÁ!" })
    .dispatchEvent("pointerdown", { button: 0, pointerType: "touch", isPrimary: true });
}

export type FormaDoBotao = { texto: string; simbolo: string | null; anel: string | null };

/**
 * Espera o botão da rodada mostrar `texto` e devolve texto, símbolo e anel lidos de uma vez, dentro
 * da página: o amarelo do e2e dura só 1,5 s, e um `expect` atrás do outro pode perdê-lo (ou ler
 * metade de um estado e metade do outro) com vários WebKit abertos. Para não perder o amarelo,
 * chame **antes** do `mesa.jogar()` e espere a promessa depois. Com `tocar`, encosta o dedo
 * (`pointerdown`, sem soltar) no mesmo quadro em que viu o texto.
 */
export async function noBotao(
  page: Page,
  texto: string,
  { tocar = false, prazoMs = 10_000 }: { tocar?: boolean; prazoMs?: number } = {},
): Promise<FormaDoBotao> {
  const lido = await page.waitForFunction(
    ({ esperado, encostar }) => {
      const b = document.querySelector<HTMLButtonElement>("button.botao-rodada");
      const atual = b?.querySelector(".botao-rodada-texto")?.textContent ?? null;
      if (b == null || atual !== esperado) return null;
      const forma = {
        texto: atual,
        simbolo: b.querySelector("[data-simbolo]")?.getAttribute("data-simbolo") ?? null,
        anel: b.querySelector("[data-anel]")?.getAttribute("data-anel") ?? null,
      };
      if (encostar) {
        b.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            button: 0,
            pointerType: "touch",
            isPrimary: true,
          }),
        );
      }
      return forma;
    },
    { esperado: texto, encostar: tocar },
    { timeout: prazoMs },
  );
  const forma = await lido.jsonValue();
  if (forma === null) throw new Error(`O botão da rodada não mostrou ${texto}`);
  return forma;
}

/** A folga de quem perde sobre o tempo do vencedor, no relógio da própria página (CEN-41). */
export const FOLGA_DE_QUEM_PERDE_MS = 300;

/**
 * Quem perde a rodada toca no JÁ! só quando o relógio da própria página passou de `msDoVencedor`
 * mais a folga desde que ela mostrou o JÁ!. Ganha o menor tempo medido **em cada celular**
 * (contado do primeiro quadro verde daquela página), não quem toca antes: se o verde de quem perde
 * chegou à tela tarde (o WebKit do CI segura quadros, ou o retrato da rodada chegou depois), um
 * toque logo depois do vencedor mediria menos que o dele. O carimbo do verde é o do quadro antes de
 * o JÁ! aparecer, então o tempo medido aqui é sempre maior que a espera.
 */
export async function tocarDepoisDoVencedor(
  page: Page,
  msDoVencedor: number,
  { prazoMs = 10_000 }: { prazoMs?: number } = {},
): Promise<void> {
  await noBotao(page, "JÁ!", { prazoMs });
  await page.evaluate(async (ms) => {
    const inicio = performance.now();
    while (performance.now() - inicio < ms) {
      await new Promise((pronto) => setTimeout(pronto, 50));
    }
  }, msDoVencedor + FOLGA_DE_QUEM_PERDE_MS);
  await tocarBotao(page);
}
