/**
 * A noite inteira na mesa só com teclado (spec E6 §6.7, CEN-58; PRODUCT.md: "mesa navegável por
 * teclado"): nenhum `click`, só `Tab`, `Shift+Tab`, `Enter`, espaço e `Esc` pelo `page.keyboard`. Os
 * robôs fazem o papel dos celulares. Dentro dela, os menores T11 e T12 da E5 (spec §6.9): depois de
 * JOGAR, um segundo Enter não começa outra rodada; depois de TIRAR, o Enter não reabre a janela.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { ALFABETO_CODIGO } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { linhaDoJogador, test } from "../comum/apoio-mesa.ts";
import { EMAIL_E2E, SENHA_E2E } from "../comum/constantes.ts";
import { instalarFalsoAuth } from "../comum/falsoAuth.ts";
import { criarRobo } from "../comum/robo.ts";
import { tecla, titulo } from "../comum/seletores.ts";

const URL_DA_MESA = new RegExp(`/mesa/([${ALFABETO_CODIGO}]{5})$`);

/**
 * Quantos `Tab` no máximo até achar o alvo: a lista da tela JOGOS é
 * dividida por todos os testes (duas paradas por jogo: ABRIR e a lixeira).
 */
const LIMITE_DE_TABS = 800;

const focado = (alvo: Locator) => alvo.evaluate((el) => el === document.activeElement);

/** `Tab` (ou `Shift+Tab`) até o foco chegar no alvo; falha se der a volta sem achar. */
async function tabAte(page: Page, alvo: Locator, { voltar = false } = {}): Promise<void> {
  await expect(alvo).toBeVisible();
  for (let i = 0; i < LIMITE_DE_TABS; i++) {
    if (await focado(alvo)) return;
    await page.keyboard.press(voltar ? "Shift+Tab" : "Tab");
  }
  throw new Error(`O Tab não chegou em ${alvo}`);
}

/** Leva o foco ao alvo pelo `Tab` e aperta Enter. */
async function enterEm(page: Page, alvo: Locator, opcoes: { voltar?: boolean } = {}) {
  await tabAte(page, alvo, opcoes);
  await page.keyboard.press("Enter");
}

const tituloDaRodada = (page: Page) => page.getByRole("heading", { level: 2, name: /^RODADA/ });

/** Renomeia o jogo pelo bloco JOGO, só com teclado, e espera o nome novo no cabeçalho. */
async function renomearPeloTeclado(page: Page, nome: string): Promise<void> {
  await enterEm(page, tecla(page, "RENOMEAR"));
  const campo = page.getByRole("textbox", { name: "NOME DO JOGO" });
  await expect(campo).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(nome);
  await page.keyboard.press("Enter");
  // o h1 só muda com o retrato do renomearJogo: tudo o que a página mandou antes já chegou
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nome);
}

test("CEN-58 · a noite inteira na mesa só com teclado", async ({ page }) => {
  test.slow();
  await instalarFalsoAuth(page.context());
  await page.goto("/mesa");

  // login: o foco começa no topo da página
  await tabAte(page, page.getByRole("textbox", { name: "E-MAIL" }));
  await page.keyboard.type(EMAIL_E2E);
  await tabAte(page, page.getByLabel("SENHA", { exact: true }));
  await page.keyboard.type(SENHA_E2E);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "JOGOS", exact: true })).toBeVisible();

  // NOVO JOGO abre a mesa; o JOGOS da sidebar volta à lista, e o ABRIR a abre de novo
  await enterEm(page, tecla(page, "NOVO JOGO"));
  await expect(page).toHaveURL(URL_DA_MESA);
  const codigo = URL_DA_MESA.exec(page.url())?.[1];
  if (codigo === undefined) throw new Error(`Sem código na URL ${page.url()}`);
  await expect(tituloDaRodada(page)).toBeVisible();
  const jogos = page.getByRole("link", { name: "JOGOS", exact: true });
  await enterEm(page, jogos, { voltar: true });
  await expect(jogos).toHaveAttribute("aria-current", "page");
  const linha = page
    .getByRole("list", { name: "JOGOS", exact: true })
    .getByRole("listitem")
    .filter({ hasText: codigo });
  await enterEm(page, linha.getByRole("button", { name: /^ABRIR / }));
  await expect(page).toHaveURL(new RegExp(`/mesa/${codigo}$`));
  await expect(tituloDaRodada(page)).toBeVisible();

  // aceitar dois robôs: o ACEITAR leva o foco à ESCALAR da linha nova
  const ana = await criarRobo(codigo, "Ana");
  const pedro = await criarRobo(codigo, "Pedro");
  await ana.pedir();
  await enterEm(page, tecla(page, "ACEITAR Ana"));
  await expect(tecla(page, "ESCALAR Ana")).toBeFocused();
  await pedro.pedir();
  await enterEm(page, tecla(page, "ACEITAR Pedro"));
  await expect(tecla(page, "ESCALAR Pedro")).toBeFocused();

  // escalar: Enter numa, espaço na outra (o espaço numa tecla focada é dela)
  await page.keyboard.press("Space");
  await expect(tecla(page, "ESCALAR Pedro")).toHaveAttribute("aria-pressed", "true");
  await enterEm(page, tecla(page, "ESCALAR Ana"), { voltar: true });
  await expect(tecla(page, "ESCALAR Ana")).toHaveAttribute("aria-pressed", "true");

  // JOGAR pelo Enter; os robôs respondem e a rodada fecha com a Ana na frente
  const jogar = tecla(page, "JOGAR");
  await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
  await enterEm(page, jogar, { voltar: true });
  await expect(tecla(page, "PARAR")).toBeVisible();
  await Promise.all([
    ana.responder({ tipo: "tempo", ms: 300 }),
    pedro.responder({ tipo: "tempo", ms: 500 }),
  ]);
  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(tecla(page, "JOGAR OUTRA VEZ")).toBeVisible();
  await expect(tituloDaRodada(page)).toHaveText("RODADA 1");

  // depois de JOGAR, um segundo Enter não começa outra rodada (E5 T11): o foco foi ao título do
  // bloco, não à JOGAR OUTRA VEZ
  await expect(tecla(page, "JOGAR OUTRA VEZ")).not.toBeFocused();
  await page.keyboard.press("Enter");
  // o RENOMEAR sai pela mesma conexão depois do Enter: com o nome novo no cabeçalho, o jogar que o
  // Enter teria mandado já teria chegado
  await renomearPeloTeclado(page, "Noite do teclado");
  await expect(tituloDaRodada(page)).toHaveText("RODADA 1");
  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(tecla(page, "PARAR")).toHaveCount(0);

  // JOGAR OUTRA VEZ pelo Enter e PARAR pelo Esc
  await enterEm(page, tecla(page, "JOGAR OUTRA VEZ"), { voltar: true });
  await expect(tecla(page, "PARAR")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(titulo(page)).toHaveText("RODADA PARADA");

  // TIRAR o Pedro pela lixeira; a janela abre com o foco nela
  await enterEm(page, tecla(page, "TIRAR DO JOGO Pedro"));
  const janela = page.getByRole("alertdialog");
  await expect(janela).toBeVisible();
  await enterEm(page, janela.getByRole("button", { name: "TIRAR", exact: true }));
  await expect(janela).toHaveCount(0);
  // depois de TIRAR o foco vai à lista JOGADORES (E5 T12), e o Enter não reabre a janela
  const lista = page.getByRole("group", { name: "JOGADORES", exact: true });
  await expect(lista).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(linhaDoJogador(page, "Pedro")).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(lista).toBeFocused();

  // ENCERRAR JOGO pela janela
  await enterEm(page, tecla(page, "ENCERRAR JOGO"));
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await enterEm(
    page,
    page.getByRole("alertdialog").getByRole("button", { name: "ENCERRAR", exact: true }),
  );
  await expect(titulo(page)).toHaveText("FIM DE JOGO!");
});
