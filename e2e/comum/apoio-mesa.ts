/** O que os testes da mesa repetem: entrar como organizador, abrir a mesa e o telão. */
import { type BrowserContext, expect, type Locator, type Page } from "@playwright/test";
import { ALFABETO_CODIGO } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { prepararSonda, test as testeDoJogador } from "./apoio-jogo.ts";
import { EMAIL_E2E, JWT_E2E, ORIGEM_E2E, SENHA_E2E, SERVIDOR_E2E } from "./constantes.ts";
import { type FalsoAuth, instalarFalsoAuth } from "./falsoAuth.ts";
import { criarRobo, fecharRobos, type Robo } from "./robo.ts";
import { tecla } from "./seletores.ts";

/**
 * O `test` dos specs da mesa: o do jogador (que fecha os contextos abertos à mão) e, ao fim de cada
 * teste, os sockets dos robôs.
 */
export const test = testeDoJogador.extend<{ fecharRobos: undefined }>({
  fecharRobos: [
    // biome-ignore lint/correctness/noEmptyPattern: o Playwright exige a desestruturação das fixtures
    async ({}, use) => {
      await use(undefined);
      fecharRobos();
    },
    { auto: true },
  ],
});

/**
 * Instala o falso do Auth no contexto da página, entra pelo formulário e espera a mesa sem jogo
 * aberto (a sidebar MEUS JOGOS ao lado, ou recolhida na janela estreita).
 */
export async function entrarComoOrganizador(page: Page): Promise<FalsoAuth> {
  const falso = await instalarFalsoAuth(page.context());
  await page.goto("/mesa");
  await page.getByRole("textbox", { name: "E-MAIL" }).fill(EMAIL_E2E);
  await page.getByLabel("SENHA", { exact: true }).fill(SENHA_E2E);
  await page.getByRole("button", { name: "ENTRAR", exact: true }).click();
  await expect(page.getByText("Escolha um jogo ou crie um novo.", { exact: true })).toBeVisible();
  return falso;
}

/** Abre a mesa do jogo na página (com sessão) e espera o bloco RODADA. */
export async function abrirMesaNaPagina(page: Page, codigo: string): Promise<void> {
  await page.goto(`/mesa/${codigo}`);
  await expect(page.getByRole("heading", { level: 2, name: /^RODADA/ })).toBeVisible();
}

/** A sidebar MEUS JOGOS à vista: na janela estreita ela é um painel, aberto pelo gatilho. */
export async function abrirSidebar(page: Page): Promise<void> {
  const gatilho = page.getByRole("button", { name: "Mostrar ou esconder MEUS JOGOS" });
  if (await gatilho.isVisible()) await gatilho.click();
  await expect(page.getByRole("button", { name: "NOVO JOGO", exact: true })).toBeVisible();
}

const URL_DA_MESA = new RegExp(`/mesa/([${ALFABETO_CODIGO}]{5})$`);

/** Entra e cria um jogo pelo NOVO JOGO da sidebar; espera a mesa dele e devolve o código. */
export async function mesaNova(page: Page): Promise<string> {
  await entrarComoOrganizador(page);
  await abrirSidebar(page);
  await page.getByRole("button", { name: "NOVO JOGO", exact: true }).click();
  await expect(page).toHaveURL(URL_DA_MESA);
  const codigo = URL_DA_MESA.exec(page.url())?.[1];
  if (codigo === undefined) throw new Error(`Sem código na URL ${page.url()}`);
  await expect(page.getByRole("heading", { level: 2, name: /^RODADA/ })).toBeVisible();
  return codigo;
}

/**
 * ESCALAR cada um pela tecla única da linha (o nome acessível não muda; o estado é o
 * `aria-pressed`), espera a JOGAR destravar e começa a rodada pelo clique.
 */
export async function jogarCom(page: Page, nomes: readonly string[]): Promise<void> {
  for (const nome of nomes) {
    await page
      .getByRole("button", { name: `ESCALAR ${nome}`, exact: true, pressed: false })
      .click();
    await expect(tecla(page, `ESCALAR ${nome}`)).toHaveAttribute("aria-pressed", "true");
  }
  const jogar = tecla(page, "JOGAR");
  await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
  await jogar.click();
  await expect(tecla(page, "PARAR")).toBeVisible();
}

/** A linha do jogador no bloco JOGADORES, achada pelo nome inteiro. */
export function linhaDoJogador(page: Page, nome: string): Locator {
  return page
    .getByRole("group", { name: "JOGADORES", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });
}

/** Um robô pede para entrar e a mesa o aceita pela tecla da tela. */
export async function entrarPelaMesa(page: Page, codigo: string, nome: string): Promise<Robo> {
  const robo = await criarRobo(codigo, nome);
  await robo.pedir();
  await page.getByRole("button", { name: `ACEITAR ${nome}`, exact: true }).click();
  await robo.esperar((r) => r.tipo === "jogo");
  await expect(linhaDoJogador(page, nome)).toBeVisible();
  return robo;
}

/** Uma aba nova do contexto com a sonda, aberta no link do telão. */
export async function abrirTelao(contexto: BrowserContext, link: string): Promise<Page> {
  const page = await contexto.newPage();
  await prepararSonda(page);
  await page.goto(link);
  return page;
}

/** O link do telão do jogo (com o segredo), pela API, como a mesa o lê. */
export async function linkDoTelaoE2e(codigo: string): Promise<string> {
  const resposta = await fetch(`${SERVIDOR_E2E}/api/jogos/${codigo}/telao`, {
    headers: { authorization: `Bearer ${JWT_E2E}`, origin: ORIGEM_E2E },
  });
  if (resposta.status !== 200)
    throw new Error(`GET /api/jogos/${codigo}/telao deu ${resposta.status}`);
  const { link } = (await resposta.json()) as { link: string };
  return link;
}
