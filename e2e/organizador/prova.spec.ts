/**
 * Provas da infraestrutura do e2e da mesa, antes dos cenários: o falso do Auth deixa entrar (e em
 * toda aba do contexto), o que ele não conhece falha alto, um robô chega à mesa do navegador e o
 * telão abre pelo link da API com a sonda.
 */
import { expect, type Response } from "@playwright/test";
import { lerSonda } from "../comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  abrirTelao,
  entrarComoOrganizador,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { HOST_WEB_E2E } from "../comum/constantes.ts";
import { CABECALHO_FALSO, instalarFalsoAuth } from "../comum/falsoAuth.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";

const nomeDoCodigo = (codigo: string) => `Código do jogo: ${[...codigo].join(" ")}`;

test("o falso do Auth deixa entrar e a mesa abre com o JWT do e2e", async ({ page }) => {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(page, codigo);
  await expect(page.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
});

test("caminho desconhecido do Auth responde 404", async ({ page }) => {
  await instalarFalsoAuth(page.context());
  await page.goto("/");
  // `page.request` não passa pelo `route`: o pedido sai da própria página
  const status = await page.evaluate(async () => (await fetch("/auth/v1/user")).status);
  expect(status).toBe(404);
});

test("um robô pede, a mesa no navegador mostra o pedido, ACEITAR o leva a JOGADORES com ONLINE", async ({
  page,
}) => {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(page, codigo);

  const ana = await criarRobo(codigo, "Ana");
  await ana.pedir();
  const aceitar = page.getByRole("button", { name: "ACEITAR Ana", exact: true });
  await expect(aceitar).toBeVisible();
  await aceitar.click();

  const jogadores = page.getByRole("group", { name: "JOGADORES", exact: true });
  const linhaDaAna = jogadores.getByRole("listitem").filter({ has: page.getByTitle("Ana") });
  // o sinal sai como texto na linha (o CSS o mostra em maiúsculas: ONLINE)
  await expect(linhaDaAna.getByText("Online", { exact: true })).toBeVisible();
  await expect(aceitar).toHaveCount(0);
  await ana.esperar((r) => r.tipo === "jogo");
});

test("o falso do Auth vale numa aba nova do mesmo contexto", async ({ page, context }) => {
  const doAuth: Response[] = [];
  context.on("response", (resposta) => {
    if (resposta.url().includes("/auth/v1/")) doAuth.push(resposta);
  });
  const urls: string[] = [];
  context.on("request", (pedido) => {
    urls.push(pedido.url());
  });

  await entrarComoOrganizador(page);
  const aba = await context.newPage();
  await aba.goto("/mesa");
  await expect(aba.getByRole("heading", { name: "MEUS JOGOS", exact: true })).toBeVisible();
  await expect(aba.getByRole("textbox", { name: "E-MAIL" })).toHaveCount(0);

  expect(urls.filter((u) => u.includes("54321"))).toEqual([]);
  // toda resposta de /auth/v1 veio do falso, nenhuma do proxy do preview
  expect(doAuth.length).toBeGreaterThan(0);
  for (const resposta of doAuth) expect(resposta.headers()[CABECALHO_FALSO]).toBe("1");
});

test("o telão abre pelo link da API e registra sons na sonda", async ({ context }) => {
  const codigo = await criarJogoE2e();
  const link = await linkDoTelaoE2e(codigo);
  expect(link).toMatch(new RegExp(`/t/${codigo}#.+`));

  const telao = await abrirTelao(context, link);
  await expect(telao.getByRole("img", { name: nomeDoCodigo(codigo) })).toBeVisible();
  await expect(telao.getByText(`Entre em ${HOST_WEB_E2E}/${codigo}`)).toBeVisible();
  const sonda = await lerSonda(telao);
  expect(Array.isArray(sonda.sons)).toBe(true);
});
