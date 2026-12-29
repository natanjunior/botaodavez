/**
 * A fumaça com a pilha de verdade (spec E6, D-93): o login no Auth do Supabase local, o servidor de
 * `packages/server` gravando no Postgres e o app num build com a chave anon de verdade. Uma rodada
 * só, do login ao APAGAR; o resto da festa mora no `e2e/` com o servidor em memória.
 */
import {
  type Browser,
  type BrowserContext,
  devices,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { noBotao } from "../e2e/comum/apoio-jogo.ts";
import { encerrarPelaMesa, minhaLinha, tecla, titulo } from "../e2e/comum/seletores.ts";
import { ALFABETO_CODIGO } from "../packages/domain/src/index.ts"; // nunca "@bdv/domain" fora dos pacotes
import { conectarBanco } from "../packages/server/src/persistencia/postgres.ts";
import { envSupabase } from "../packages/server/src/teste/supabase.ts";
import { lerConta } from "./preparar.ts";

const URL_DA_MESA = new RegExp(`/mesa/([${ALFABETO_CODIGO}]{5})$`);
const AGUARDANDO = "Aguardando o organizador aceitar…";
/** A gravação passa pela fila assíncrona (`persistencia/fila.ts`): o banco chega um pouco depois. */
const PRAZO_DO_BANCO_MS = 10_000;

/**
 * O meu tempo em ms, lido da minha linha da ORDEM DE CHEGADA quando a rodada fecha (`"0,287"` →
 * `287`; o MEU TEMPO saiu, spec R1 §7.4).
 */
async function msDaMinhaLinha(page: Page): Promise<number> {
  await expect(minhaLinha(page)).toContainText(/\d,\d{3}/);
  const texto = await minhaLinha(page).locator(".lista-valor .sr-only").textContent();
  if (texto === null || !/^\d+,\d{3}$/.test(texto)) throw new Error(`Sem tempo na linha ${texto}`);
  return Math.round(Number(texto.replace(",", ".")) * 1000);
}

const linhaDaLista = (page: Page, lista: string, nome: string) =>
  page
    .getByRole("list", { name: lista, exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

/** A linha do jogo em MEUS JOGOS, achada pelo código no detalhe dela. */
const linhaDoJogo = (page: Page, codigo: string) =>
  page
    .getByRole("list", { name: "MEUS JOGOS", exact: true })
    .getByRole("listitem")
    .filter({ hasText: codigo });

/** Um celular Pixel 7 num contexto novo, no app da fumaça. */
async function celular(browser: Browser, baseURL: string, abertos: BrowserContext[]) {
  const { defaultBrowserType: _motor, ...pixel } = devices["Pixel 7"];
  const contexto = await browser.newContext({ ...pixel, baseURL, serviceWorkers: "block" });
  abertos.push(contexto);
  return contexto.newPage();
}

/** O código digitado na `/` (CEN-06), o nome e o ENTRAR; espera o aguardando. */
async function entrarPeloCodigo(page: Page, codigo: string, nome: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Código do jogo" }).fill(codigo);
  await tecla(page, "ENTRAR").click();
  await expect(page).toHaveURL(new RegExp(`/${codigo}$`));
  await page.getByRole("textbox", { name: "NOME" }).fill(nome);
  await tecla(page, "ENTRAR").click();
  await expect(page.getByText(AGUARDANDO, { exact: true })).toBeVisible();
}

test("CEN-01 · CEN-02 · CEN-06 · CEN-61 · CEN-28 · CEN-43 · CEN-50 · CEN-54 · CEN-55 · uma rodada com o Postgres e o Auth de verdade", async ({
  page: mesa,
  browser,
}, testInfo) => {
  test.slow();
  const baseURL = testInfo.project.use.baseURL;
  if (baseURL === undefined) throw new Error("O projeto completo precisa de baseURL");
  const conta = lerConta();
  const sql = conectarBanco({ urlBanco: envSupabase().urlBanco, prepararConsultas: false });
  const abertos: BrowserContext[] = [];
  try {
    // 1. login pela tela, no Auth de verdade (CEN-01), e NOVO JOGO (CEN-02)
    await mesa.goto("/mesa");
    await mesa.getByRole("textbox", { name: "E-MAIL" }).fill(conta.email);
    await mesa.getByLabel("SENHA", { exact: true }).fill(conta.senha);
    await tecla(mesa, "ENTRAR").click();
    await expect(mesa.getByRole("heading", { name: "MEUS JOGOS", exact: true })).toBeVisible();
    await tecla(mesa, "NOVO JOGO").click();
    await expect(mesa).toHaveURL(URL_DA_MESA);
    const codigo = URL_DA_MESA.exec(mesa.url())?.[1];
    if (codigo === undefined) throw new Error(`Sem código na URL ${mesa.url()}`);
    await expect(mesa.getByRole("heading", { level: 1 })).toHaveText(/^Jogo de \d{2}\/\d{2}$/);
    const nomeDoJogo = (await mesa.getByRole("heading", { level: 1 }).textContent()) ?? "";

    // 2. dois celulares pelo código (CEN-06); a mesa aceita (CEN-61) e escala os dois
    const ana = await celular(browser, baseURL, abertos);
    await entrarPeloCodigo(ana, codigo, "Ana");
    const pedro = await celular(browser, baseURL, abertos);
    await entrarPeloCodigo(pedro, codigo, "Pedro");
    const celulares = [
      { nome: "Ana", page: ana },
      { nome: "Pedro", page: pedro },
    ];
    for (const { nome, page } of celulares) {
      await tecla(mesa, `ACEITAR ${nome}`).click();
      await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
    }
    for (const { nome } of celulares) await tecla(mesa, `ESCALAR ${nome}`).click();
    for (const { page } of celulares) {
      await expect(titulo(page)).toHaveText("VOCÊ FOI ESCALADO!");
    }

    // 3. JOGAR: os dois tocam no verde e veem o próprio tempo na minha linha da ordem (CEN-28); a
    // mesa mostra o resultado (CEN-43). O Pedro toca depois de o toque da Ana responder
    const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    const jogar = tecla(mesa, "JOGAR");
    await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
    await jogar.click();
    await anaToca;
    await expect(tecla(ana, "APERTOU")).toBeVisible();
    await noBotao(pedro, "JÁ!", { tocar: true });
    const msAna = await msDaMinhaLinha(ana);
    const msPedro = await msDaMinhaLinha(pedro);

    const ordem = mesa.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true });
    await expect(ordem.getByRole("listitem")).toHaveCount(2);
    for (const [nome, ms] of [
      ["Ana", msAna],
      ["Pedro", msPedro],
    ] as const) {
      await expect(linhaDaLista(mesa, "ORDEM DE CHEGADA", nome)).toContainText(
        (ms / 1000).toFixed(3).replace(".", ","),
      );
    }
    if (msAna !== msPedro) {
      const vencedor = msAna < msPedro ? "ANA" : "PEDRO";
      await expect(titulo(mesa)).toHaveText(`${vencedor} VENCEU!`);
    }

    // 4. ENCERRAR e FIM DE JOGO! (CEN-54)
    await encerrarPelaMesa(mesa);
    for (const { page } of celulares) await expect(titulo(page)).toHaveText("FIM DE JOGO!");

    // 5. o Postgres guardou a rodada fechada e as duas respostas com os tempos da tela (CEN-50)
    await expect
      .poll(
        async () =>
          (await sql<{ estado: string }[]>`select estado from rodadas where jogo = ${codigo}`).map(
            (r) => r.estado,
          ),
        { timeout: PRAZO_DO_BANCO_MS },
      )
      .toEqual(["fechada"]);
    await expect
      .poll(
        async () =>
          (
            await sql<{ tipo: string; ms: number | null }[]>`
              select r.tipo, r.ms from respostas r join rodadas d on d.id = r.rodada
              where d.jogo = ${codigo} order by r.ms`
          ).map(({ tipo, ms }) => `${tipo} ${ms}`),
        { timeout: PRAZO_DO_BANCO_MS },
      )
      .toEqual([msAna, msPedro].sort((a, b) => a - b).map((ms) => `tempo ${ms}`));

    // 6. APAGAR pela lista MEUS JOGOS, com o código na confirmação: o jogo some da lista e o
    // banco guarda a linha com `apagado_em` (CEN-55, exclusão lógica)
    await mesa.goto("/mesa");
    await expect(mesa.getByRole("heading", { name: "MEUS JOGOS", exact: true })).toBeVisible();
    await linhaDoJogo(mesa, codigo)
      .getByRole("button", { name: `Mais opções de ${nomeDoJogo}`, exact: true })
      .click();
    await mesa.getByRole("menuitem", { name: "APAGAR", exact: true }).click();
    const janela = mesa.getByRole("alertdialog");
    await expect(
      janela.getByText("O jogo e a única rodada saem da sua lista. Não dá para desfazer.", {
        exact: true,
      }),
    ).toBeVisible();
    await janela.getByRole("textbox", { name: "Nome ou código do jogo" }).fill(codigo);
    await janela.getByRole("button", { name: "APAGAR", exact: true }).click();
    await expect(linhaDoJogo(mesa, codigo)).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (
            await sql<{ apagado: boolean }[]>`
              select apagado_em is not null as apagado from jogos where codigo = ${codigo}`
          ).map((r) => r.apagado),
        { timeout: PRAZO_DO_BANCO_MS },
      )
      .toEqual([true]);
    // Depois do reload, a lista vem do servidor de verdade: espera o GET responder e confere
    // que o corpo não traz o jogo apagado (a tecla NOVO JOGO aparece antes de a lista chegar)
    const lida = mesa.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/jogos" && r.request().method() === "GET",
    );
    await mesa.reload();
    const resposta = await lida;
    expect(resposta.ok()).toBe(true);
    expect(await resposta.text()).not.toContain(codigo);
    await expect(tecla(mesa, "NOVO JOGO")).toBeVisible();
    await expect(linhaDoJogo(mesa, codigo)).toHaveCount(0);
  } finally {
    await Promise.all(abertos.map((c) => c.close()));
    await sql.end();
  }
});
