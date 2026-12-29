/** A sala vista do celular: presença, trocar o nome, nome do jogo e quem chega no meio. */
import { expect, type Page } from "@playwright/test";
import {
  entrarNoJogo,
  jogadorNaSala,
  mostrar,
  ocultar,
  paginaDoAparelho,
  prepararSonda,
  test,
} from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "../comum/mesa.ts";
import { controlarRede } from "../comum/rede.ts";
import { abrirMenu, noMenu, reconectando, tecla, titulo } from "../comum/seletores.ts";

/** A volta da rede espera a próxima tentativa do cliente (até 8 s de espera crescente). */
const PRAZO_DA_VOLTA_MS = 15_000;

const linha = (page: Page, nome: string) =>
  page.getByRole("list", { name: "JOGADORES" }).getByRole("listitem").filter({ hasText: nome });

const presencaDe = (mesa: Mesa, nome: string, presenca: "online" | "offline", prazoMs?: number) =>
  mesa.esperar((r) => r.jogadores.some((j) => j.nome === nome && j.presenca === presenca), prazoMs);

test("CEN-18 · a luz de quem cai vira OFFLINE no outro celular e volta sozinha", async ({
  browser,
}) => {
  // dois celulares e a espera da reconexão: no WebKit com a máquina carregada passa dos 30 s
  test.slow();
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  // a rede só se controla nas conexões abertas depois do `controlarRede`: antes do `goto`
  const bia = await paginaDoAparelho(browser);
  await prepararSonda(bia);
  const rede = await controlarRede(bia);
  await entrarNoJogo(bia, codigo, "Bia");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Bia"));
  await mesa.aceitar("Bia");
  await expect(linha(ana, "Bia").getByText("Online", { exact: true })).toBeVisible();

  await rede.cair();

  await expect(linha(ana, "Bia").getByText("Offline", { exact: true })).toBeVisible();
  // no celular dela, a luz do card do jogo apaga e diz RECONECTANDO (spec R1 §7.4)
  await expect(reconectando(bia)).toBeVisible();

  await rede.voltar();

  await expect(linha(ana, "Bia").getByText("Online", { exact: true })).toBeVisible({
    timeout: PRAZO_DA_VOLTA_MS,
  });
  await expect(bia.getByText("ONLINE", { exact: true })).toBeVisible();
  mesa.fechar();
});

test("CEN-64 · trocar o nome fora da rodada; a mesa vê Aninha", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const id = mesa.idDe("Ana");

  const painel = await abrirMenu(page);
  await noMenu(page, "TROCAR NOME").click();
  await painel.getByRole("textbox", { name: "NOME" }).fill("Aninha");
  await noMenu(page, "SALVAR").click();

  await mesa.esperar((r) =>
    r.jogadores.some((j) => j.participacaoId === id && j.nome === "Aninha"),
  );
  // o painel volta ao menu, com o nome novo no topo e na tecla do avatar
  await expect(painel.getByRole("heading", { name: "Aninha", exact: true })).toBeVisible();
  await expect(painel.getByRole("textbox", { name: "NOME" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(painel).toHaveCount(0);
  await expect(tecla(page, "Menu de Aninha")).toBeVisible();
  await expect(linha(page, "Aninha")).toBeVisible();
  mesa.fechar();
});

test("o cabeçalho mostra o nome dado por renomearJogo", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Ana");

  await mesa.renomearJogo("Natal 2026");

  await expect(page.getByRole("heading", { name: "Natal 2026", exact: true })).toBeVisible();
  mesa.fechar();
});

test("CEN-17 · aceito no meio da rodada vira espectador", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  // Ana e Bia são robôs que caem logo depois do JOGAR: a trava do servidor só corta quem está
  // online, e a rodada fica em andamento pelo tempo que o Zeca levar
  const robos = [];
  for (const nome of ["Ana", "Bia"]) {
    const robo = await jogadorRobo(codigo, nome);
    robo.pedir();
    await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
    await mesa.aceitar(nome);
    robos.push(robo);
  }
  await mesa.escalar(["Ana", "Bia"]);
  await mesa.jogar();
  for (const robo of robos) robo.fechar();

  const zeca = await paginaDoAparelho(browser);
  await entrarNoJogo(zeca, codigo, "Zeca");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Zeca"));
  await mesa.aceitar("Zeca");

  await expect(zeca.getByRole("heading", { name: "RODADA 1", exact: true })).toBeVisible();
  // quem assiste: o confronto com uma linha por jogador e o botão apagado em ASSISTINDO, sem
  // toque (spec R1 §7.4; os RIVAIS saíram, DJ-15)
  await expect(
    zeca.getByRole("list", { name: "Ana × Bia", exact: true }).getByRole("listitem"),
  ).toHaveCount(2);
  await expect(tecla(zeca, "ASSISTINDO")).toHaveAttribute("aria-disabled", "true");
  await expect(tecla(zeca, "JÁ!")).toHaveCount(0);
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");
  expect(mesa.retrato().rodada?.escalados).not.toContain(mesa.idDe("Zeca"));

  // da próxima em diante ele pode ser escalado
  await mesa.parar();
  await mesa.escalar(["Ana", "Zeca"]);
  await expect(titulo(zeca)).toHaveText("VOCÊ FOI ESCALADO!");
  mesa.fechar();
});

test("página oculta fica OFFLINE na mesa e volta ONLINE ao mostrar", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Ana");
  await presencaDe(mesa, "Ana", "online");

  await ocultar(page);
  await presencaDe(mesa, "Ana", "offline");

  await mostrar(page);
  await presencaDe(mesa, "Ana", "online", PRAZO_DA_VOLTA_MS);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  mesa.fechar();
});
