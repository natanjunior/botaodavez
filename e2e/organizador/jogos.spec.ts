/**
 * Meus jogos e o nome do jogo (CEN-02, 03, 04, 55). A lista é do organizador do e2e, que todos os
 * testes dividem: cada um acha a sua linha pelo código, nunca pelo nome nem pela posição.
 */
import { expect, type Page } from "@playwright/test";
import { ALFABETO_CODIGO } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import {
  abrirMesaNaPagina,
  abrirTelao,
  entrarComoOrganizador,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";

/** A mesa de um jogo, com o código na URL. */
const URL_DA_MESA = new RegExp(`/mesa/([${ALFABETO_CODIGO}]{5})$`);

const nomeDoCodigo = (codigo: string) => `Código do jogo: ${[...codigo].join(" ")}`;

/** O "Jogo de <dia>" de agora, no fuso do `nomePadraoJogo`. */
const nomePadraoDeHoje = () =>
  `Jogo de ${new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(Date.now())}`;

/** A linha do jogo na tela JOGOS, achada pelo código no detalhe dela. */
const linhaDoJogo = (page: Page, codigo: string) =>
  page
    .getByRole("list", { name: "JOGOS", exact: true })
    .getByRole("listitem")
    .filter({ hasText: codigo });

/** NOVO JOGO na tela JOGOS; espera a mesa e devolve o código da URL. */
async function novoJogo(page: Page): Promise<string> {
  await page.getByRole("button", { name: "NOVO JOGO", exact: true }).click();
  await expect(page).toHaveURL(URL_DA_MESA);
  const codigo = URL_DA_MESA.exec(page.url())?.[1];
  if (codigo === undefined) throw new Error(`Sem código na URL ${page.url()}`);
  return codigo;
}

test("CEN-02 · NOVO JOGO abre a mesa com Jogo de <dia>, código e QR", async ({ page }) => {
  await entrarComoOrganizador(page);
  // o dia de antes e o de depois: o teste pode cruzar a meia-noite
  const antes = nomePadraoDeHoje();

  const codigo = await novoJogo(page);

  await expect(page.getByRole("heading", { level: 2, name: /^RODADA/ })).toBeVisible();
  const titulo = page.getByRole("heading", { level: 1 });
  await expect(titulo).toHaveText(/^Jogo de \d{2}\/\d{2}$/);
  expect([antes, nomePadraoDeHoje()]).toContain(await titulo.textContent());
  await expect(page.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
  await expect(
    page.getByRole("img", { name: "QR para entrar no jogo", exact: true }),
  ).toBeVisible();
});

test("CEN-04 · dois jogos na lista, cada um com o seu código, e os dois abrem", async ({
  page,
}) => {
  await entrarComoOrganizador(page);

  // a tecla JOGOS da sidebar volta à tela dos jogos, onde está o NOVO JOGO
  const jogos = page.getByRole("link", { name: "JOGOS", exact: true });
  const primeiro = await novoJogo(page);
  await jogos.click();
  const segundo = await novoJogo(page);
  await expect(jogos).not.toHaveAttribute("aria-current", "page");
  await jogos.click();
  await expect(jogos).toHaveAttribute("aria-current", "page");

  expect(segundo).not.toBe(primeiro);
  await expect(linhaDoJogo(page, primeiro)).toHaveCount(1);
  await expect(linhaDoJogo(page, segundo)).toHaveCount(1);

  for (const codigo of [primeiro, segundo]) {
    await linhaDoJogo(page, codigo)
      .getByRole("button", { name: /^ABRIR / })
      .click();
    await expect(page).toHaveURL(new RegExp(`/mesa/${codigo}$`));
    await expect(page.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
    await jogos.click();
  }
});

test("CEN-03 · RENOMEAR muda o nome na mesa, no telão e no retrato de um jogador", async ({
  page,
  context,
}) => {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(page, codigo);
  const ana = await criarRobo(codigo, "Ana");
  await ana.pedir();
  await page.getByRole("button", { name: "ACEITAR Ana", exact: true }).click();
  await ana.esperar((r) => r.tipo === "jogo");
  const telao = await abrirTelao(context, await linkDoTelaoE2e(codigo));
  await expect(telao.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();

  await page.bringToFront();
  await page.getByRole("button", { name: "RENOMEAR", exact: true }).click();
  await page.getByRole("textbox", { name: "NOME DO JOGO" }).fill("Ceia");
  await page.getByRole("button", { name: "SALVAR", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Ceia", exact: true })).toBeVisible();
  await expect(telao.getByRole("heading", { level: 1, name: "Ceia", exact: true })).toBeVisible();
  await ana.esperar((r) => r.tipo === "jogo" && r.nomeJogo === "Ceia");
});

test("CEN-55 · apagar pela lista com a confirmação digitada, e o telão aberto mostra que o link não vale mais", async ({
  page,
  context,
}) => {
  const codigo = await criarJogoE2e();
  // outro jogo que continua na lista: prova que ela carregou depois do reload
  const outro = await criarJogoE2e();
  const telao = await abrirTelao(context, await linkDoTelaoE2e(codigo));
  await expect(telao.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
  await page.bringToFront();
  await entrarComoOrganizador(page);

  await linhaDoJogo(page, codigo)
    .getByRole("button", { name: /^Apagar Jogo de / })
    .click();
  const janela = page.getByRole("alertdialog");
  await expect(
    janela.getByText("Esse jogo ainda não tem rodadas. Ele some para sempre.", { exact: true }),
  ).toBeVisible();
  // travada até digitar o nome ou o código
  const apagar = janela.getByRole("button", { name: "APAGAR", exact: true });
  await expect(apagar).toHaveAttribute("aria-disabled", "true");
  await janela.getByRole("textbox", { name: "Nome ou código do jogo" }).fill(codigo.toLowerCase());
  await expect(apagar).not.toHaveAttribute("aria-disabled", "true");
  await apagar.click();

  await expect(linhaDoJogo(page, codigo)).toHaveCount(0);
  await expect(
    telao.getByText("Esse link de telão não vale mais. Peça o link novo na mesa.", { exact: true }),
  ).toBeVisible();
  // e não volta na próxima leitura da lista
  await page.reload();
  await expect(page.getByRole("button", { name: "NOVO JOGO", exact: true })).toBeVisible();
  await expect(page.getByText("Carregando…", { exact: true })).toHaveCount(0);
  await expect(linhaDoJogo(page, outro)).toBeVisible();
  await expect(linhaDoJogo(page, codigo)).toHaveCount(0);
});
