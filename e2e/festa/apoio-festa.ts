/**
 * O que as jornadas da festa (spec E6 §6.2) repetem: cada pessoa num contexto próprio do navegador
 * do projeto, a mesa aceitando pela tela e o prazo maior de quem abre cinco ou seis contextos.
 *
 * Memória do runner: no máximo 6 contextos por teste (mesa, telão e até 4 celulares). A mesa e o
 * telão dividem um contexto quando a cena pede abas do mesmo navegador (o ABRIR TELÃO).
 *
 * Robôs: o `jogadorRobo` (`e2e/comum/mesa.ts`) não entra no `fecharRobos` da fixture (só o
 * `criarRobo` entra); quem o usa fecha o robô à mão num `try/finally`.
 */
import {
  type Browser,
  type BrowserContextOptions,
  devices,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { entrarNoJogo, prepararSondaDoContexto, registrarContexto } from "../comum/apoio-jogo.ts";
import { linhaDoJogador, test } from "../comum/apoio-mesa.ts";
import { ORIGEM_E2E } from "../comum/constantes.ts";
import { tecla } from "../comum/seletores.ts";

/** O celular de cada projeto da festa: o motor é o do projeto, o aparelho é este. */
export const CELULAR: Record<string, (typeof devices)[string]> = {
  "festa-android": devices["Pixel 7"],
  "festa-iphone": devices["iPhone 14"],
};

export type Papel = "mesa" | "telao" | "celular";

/**
 * Uma pessoa num contexto novo do `browser` do projeto: o `use` do projeto (`baseURL`,
 * `serviceWorkers: "block"`, tela grande) e, para o celular, o aparelho por cima. A sonda já vem
 * no contexto (antes de qualquer `goto`), para valer também nas páginas que o app abrir; a
 * fixture `fecharContextos` fecha o contexto no fim do teste. A pausa da revelação sai encurtada,
 * a não ser que `sonda.pausaRevelacaoMs` diga outra (o CEN-43 usa a de verdade).
 */
export async function pessoa(
  browser: Browser,
  papel: Papel,
  sonda: { pausaRevelacaoMs?: number } = {},
): Promise<Page> {
  const info = test.info();
  // `trace` e `defaultBrowserType` são do projeto (e do aparelho), não do contexto
  const { trace: _trace, defaultBrowserType: _tipo, ...uso } = info.project.use;
  let aparelho: BrowserContextOptions = {};
  if (papel === "celular") {
    const celular = CELULAR[info.project.name];
    if (celular === undefined) throw new Error(`Sem celular para o projeto ${info.project.name}`);
    const { defaultBrowserType: _motor, ...opcoes } = celular;
    aparelho = opcoes;
  }
  const contexto = await browser.newContext({
    ...(uso as BrowserContextOptions),
    ...aparelho,
    baseURL: ORIGEM_E2E,
  });
  registrarContexto(contexto);
  await prepararSondaDoContexto(contexto, sonda);
  return contexto.newPage();
}

/**
 * O WebKit (`festa-iphone`) multiplica o prazo do `test.slow()` por isto. O plano pedia o dobro,
 * como nas E4 e E5; medido no Windows, a Noite de Natal leva ~2,9 min sozinha e passa dos 3 min
 * com o `festa-android` rodando junto (cada ação do WebKit custa 2–3 s com cinco páginas abertas).
 */
const VEZES_NO_WEBKIT = 3;

/**
 * O prazo da festa: cinco ou seis contextos por teste pedem sempre o `test.slow()`, e o WebKit
 * (`festa-iphone`) um prazo maior ainda.
 */
export function festaLenta(testInfo: TestInfo): void {
  test.slow();
  if (testInfo.project.name === "festa-iphone") {
    testInfo.setTimeout(testInfo.timeout * VEZES_NO_WEBKIT);
  }
}

/** O celular abre o link do jogo, escreve o nome, aperta ENTRAR e espera o aguardando. */
export async function celularEntra(page: Page, codigo: string, nome: string): Promise<void> {
  await entrarNoJogo(page, codigo, nome);
}

/** ACEITAR pela tecla da mesa do navegador; a pessoa aparece em JOGADORES com Online. */
export async function mesaAceita(mesa: Page, nome: string): Promise<void> {
  await tecla(mesa, `ACEITAR ${nome}`).click();
  await expect(linhaDoJogador(mesa, nome).getByText("Online", { exact: true })).toBeVisible();
}
