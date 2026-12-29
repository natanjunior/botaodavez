/**
 * O telão ao vivo, aberto pelo link da API numa aba do mesmo navegador da mesa (CEN-30, 51 a 54;
 * D-53). Os jogadores são robôs; a mesa é a tela de verdade.
 */
import { expect, type Page } from "@playwright/test";
import { lerSonda } from "../comum/apoio-jogo.ts";
import {
  abrirTelao,
  entrarPelaMesa,
  jogarCom,
  linkDoTelaoE2e,
  mesaNova,
  test,
} from "../comum/apoio-mesa.ts";
import { HOST_WEB_E2E } from "../comum/constantes.ts";
import { encerrarPelaMesa, tecla, titulo } from "../comum/seletores.ts";

const lista = (page: Page, nome: string) => page.getByRole("list", { name: nome, exact: true });
const linha = (page: Page, rotulo: string, nome: string) =>
  lista(page, rotulo)
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });
/** Um tempo escrito na tela, como `0,287`. */
const TEMPO = /\d,\d{3}/;
const LINK_INVALIDO = "Esse link de telão não vale mais. Peça o link novo na mesa.";

/** Ana e Pedro na mesa e o telão aberto. */
async function mesaComTelao(page: Page) {
  const codigo = await mesaNova(page);
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const pedro = await entrarPelaMesa(page, codigo, "Pedro");
  const telao = await abrirTelao(page.context(), await linkDoTelaoE2e(codigo));
  await expect(lista(telao, "JOGADORES").getByRole("listitem")).toHaveCount(2);
  return { codigo, ana, pedro, telao };
}

test("CEN-51 · o telão mostra QR, código, jogadores com presença e o último vencedor", async ({
  page,
}) => {
  const { codigo, ana, pedro, telao } = await mesaComTelao(page);

  await expect(
    telao.getByRole("img", { name: `QR code para entrar em ${HOST_WEB_E2E}/${codigo}` }),
  ).toBeVisible();
  await expect(
    telao.getByRole("img", { name: `Código do jogo: ${[...codigo].join(" ")}` }),
  ).toBeVisible();
  // o endereço sem http (DT-13)
  await expect(telao.getByText(`Entre em ${HOST_WEB_E2E}/${codigo}`)).toBeVisible();
  // sem vencedor ainda, nenhum display só para dizer isso
  await expect(lista(telao, "ÚLTIMO VENCEDOR")).toHaveCount(0);

  await jogarCom(page, ["Ana", "Pedro"]);
  await ana.responder({ tipo: "tempo", ms: 312 });
  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");
  await pedro.cair();
  // o telão volta ao parado quando a escalação muda depois do resultado (CEN-44)
  await tecla(page, "ESCALAR Pedro").click();

  await expect(linha(telao, "JOGADORES", "Ana").getByText("Online", { exact: true })).toBeVisible();
  await expect(
    linha(telao, "JOGADORES", "Pedro").getByText("Offline", { exact: true }),
  ).toBeVisible();
  const ultimo = lista(telao, "ÚLTIMO VENCEDOR");
  await expect(ultimo).toContainText("Ana");
  await expect(ultimo).toContainText("0,312");
});

test("CEN-52, 30 · na rodada, já apertou sem tempo", async ({ page }) => {
  const { ana, pedro, telao } = await mesaComTelao(page);
  // uma rodada antes, para o retrato já ter tempos que o telão poderia vazar
  await jogarCom(page, ["Ana", "Pedro"]);
  await ana.responder({ tipo: "tempo", ms: 312 });
  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");

  await tecla(page, "JOGAR OUTRA VEZ").click();
  await expect(telao.getByText("RODADA 2 · VALENDO!", { exact: true })).toBeVisible();
  await expect(telao.getByText("Ana × Pedro", { exact: true })).toBeVisible();
  await ana.responder({ tipo: "tempo", ms: 287 });

  await expect(
    linha(telao, "JOGADORES", "Ana").getByText("Já apertou", { exact: true }),
  ).toBeVisible();
  await expect(
    linha(telao, "JOGADORES", "Pedro").getByText("Aguardando", { exact: true }),
  ).toBeVisible();
  await expect(telao.getByText("JÁ APERTARAM 1/2", { exact: true })).toBeVisible();
  await expect(telao.locator("main")).not.toContainText(TEMPO);
});

test("CEN-53 · revelação com rufar e vitória registrados pela sonda, depois de LIGAR SOM", async ({
  page,
}) => {
  const { ana, pedro, telao } = await mesaComTelao(page);
  // em destaque, na área útil, com o porquê (DT-10)
  const semSom = "O telão está sem som. Clique para ouvir o rufar e a vitória.";
  const ligar = telao.getByRole("button", { name: "LIGAR SOM", exact: true });
  await expect(ligar).toBeInViewport({ ratio: 1 });
  await expect(telao.getByText(semSom, { exact: true })).toBeVisible();
  await ligar.click();
  // liberado, o destaque some e fica a tecla de mudo
  await expect(telao.getByRole("button", { name: "DESLIGAR SOM", exact: true })).toBeVisible();
  await expect(telao.getByText(semSom, { exact: true })).toHaveCount(0);

  await jogarCom(page, ["Ana", "Pedro"]);
  await ana.responder({ tipo: "tempo", ms: 312 });
  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");

  await expect.poll(async () => (await lerSonda(telao)).sons).toEqual(["rufar", "vitoria"]);
  expect((await lerSonda(telao)).audio).toEqual(["liberado", "liberado"]);
});

test("CEN-54 · ENCERRAR mostra o FIM DE JOGO na mesa com os tempos e no telão só o melhor da noite", async ({
  page,
}) => {
  const { ana, pedro, telao } = await mesaComTelao(page);
  await jogarCom(page, ["Ana", "Pedro"]);
  await ana.responder({ tipo: "tempo", ms: 250 });
  await pedro.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await tecla(page, "JOGAR OUTRA VEZ").click();
  await ana.responder({ tipo: "tempo", ms: 500 });
  await pedro.responder({ tipo: "tempo", ms: 300 });
  await expect(titulo(page)).toHaveText("PEDRO VENCEU!");

  await encerrarPelaMesa(page);

  await expect(linha(page, "VITÓRIAS · MELHOR TEMPO", "Ana")).toContainText("0,250");
  await expect(linha(page, "VITÓRIAS · MELHOR TEMPO", "Pedro")).toContainText("0,300");
  await expect(lista(page, "MELHOR TEMPO DA NOITE")).toContainText("0,250");

  await expect(telao.getByText("FIM DE JOGO · MAIS VITÓRIAS", { exact: true })).toBeVisible();
  // 1 vitória cada: o melhor tempo desempata a posição (D-91), e só a Ana fica em 1º
  await expect(telao.locator(".telao-campeao-nome")).toHaveText("Ana");
  await expect(linha(telao, "PLACAR", "Ana")).toContainText("1 vitória");
  await expect(linha(telao, "PLACAR", "Pedro")).toContainText("1 vitória");
  await expect(lista(telao, "PLACAR")).not.toContainText(TEMPO);
  await expect(telao.getByText("MELHOR TEMPO DA NOITE · Ana · 0,250")).toBeVisible();
  await expect(telao.locator("main")).not.toContainText("0,300");
});

test("D-53 · TROCAR LINK DO TELÃO derruba o telão aberto e o link novo abre", async ({ page }) => {
  const codigo = await mesaNova(page);
  const antigo = await linkDoTelaoE2e(codigo);
  const telao = await abrirTelao(page.context(), antigo);
  const codigoNoTelao = telao.getByRole("img", {
    name: `Código do jogo: ${[...codigo].join(" ")}`,
  });
  await expect(codigoNoTelao).toBeVisible();

  await tecla(page, "TROCAR LINK DO TELÃO").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "TROCAR", exact: true }).click();

  await expect(telao.getByText(LINK_INVALIDO, { exact: true })).toBeVisible();
  await expect(codigoNoTelao).toHaveCount(0);
  const novo = await linkDoTelaoE2e(codigo);
  expect(novo).not.toBe(antigo);
  // colado na mesma aba: só o fragmento muda, e o telão precisa reconectar
  await telao.goto(novo);
  await expect(codigoNoTelao).toBeVisible();
});

/** 12 é o teto de uma coluna (acima disso o telão vai para 2 colunas). */
const DOZE = [
  "Ana",
  "Pedro",
  "Bia",
  "Caio",
  "Duda",
  "Enzo",
  "Gabi",
  "Hugo",
  "Iris",
  "João",
  "Lara",
  "Maria",
];

test("D-72 · com 12 jogadores, o parado e o fim cabem em 1280×720 e em 1920×1080", async ({
  page,
}) => {
  test.slow();
  const codigo = await mesaNova(page);
  const robos = [];
  for (const nome of DOZE) robos.push(await entrarPelaMesa(page, codigo, nome));
  const telao = await abrirTelao(page.context(), await linkDoTelaoE2e(codigo));
  await expect(lista(telao, "JOGADORES").getByRole("listitem")).toHaveCount(12);

  await jogarCom(page, ["Ana", "Pedro"]);
  await robos[0]?.responder({ tipo: "tempo", ms: 312 });
  await robos[1]?.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");
  await tecla(page, "ESCALAR Pedro").click();
  await expect(lista(telao, "ÚLTIMO VENCEDOR")).toContainText("0,312");

  const cabe = async (nomeDaLista: string) => {
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ]) {
      await telao.setViewportSize(viewport);
      await expect(
        lista(telao, nomeDaLista),
        `${nomeDaLista} em ${viewport.width}×${viewport.height}`,
      ).toBeInViewport({ ratio: 1 });
    }
  };
  await cabe("JOGADORES");
  await cabe("ÚLTIMO VENCEDOR");

  await encerrarPelaMesa(page);
  await expect(telao.getByText("FIM DE JOGO · MAIS VITÓRIAS", { exact: true })).toBeVisible();
  await cabe("PLACAR");
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
  ]) {
    await telao.setViewportSize(viewport);
    await expect(telao.locator(".telao-melhor")).toBeInViewport({ ratio: 1 });
  }
});
