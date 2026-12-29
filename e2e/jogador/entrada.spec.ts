/** Entrar no jogo pelo celular: pedido, recusa, volta, troca de pessoa e códigos que não valem. */
import { expect, type Page } from "@playwright/test";
import {
  entrarNoJogo,
  jogadorNaSala,
  noBotao,
  paginaDoAparelho,
  prepararSonda,
  test,
  tocarBotao,
} from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e } from "../comum/mesa.ts";
import { abrirMenu, noMenu, tecla } from "../comum/seletores.ts";

const AGUARDANDO = "Aguardando o organizador aceitar…";
const INEXISTENTE = "Não achamos esse jogo. Confere o código?";
const OUTRA_PESSOA = "NÃO É VOCÊ? ENTRAR COMO OUTRA PESSOA";

const nomeEmUso = (nome: string) =>
  `Já tem alguém com o nome ${nome} nesse jogo. Escolhe outro nome.`;

const campoNome = (page: Page) => page.getByRole("textbox", { name: "NOME" });
const entrar = (page: Page) => page.getByRole("button", { name: "ENTRAR", exact: true });
/** Exato: a região viva do display repete a frase com o nome junto. */
const aguardando = (page: Page) => page.getByText(AGUARDANDO, { exact: true });
const online = (page: Page) => page.getByText("ONLINE", { exact: true });
/** O texto à vista do aviso; a região viva ao lado o repete. */
const aviso = (page: Page, texto: string) => page.locator(".aviso-texto", { hasText: texto });
const lerToken = (page: Page) => page.evaluate(() => localStorage.getItem("bdv:token"));

test("CEN-06 · CEN-61 · pede, aguarda, é aceito e vê a sala com ONLINE", async ({ page }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);

  await entrarNoJogo(page, codigo, "Ana");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.aceitar("Ana");

  await expect(online(page)).toBeVisible();
  await expect(aguardando(page)).toHaveCount(0);
  await expect(
    page.getByRole("list", { name: "JOGADORES" }).getByRole("listitem").filter({ hasText: "Ana" }),
  ).toContainText("Online");
  await mesa.esperar((r) => r.jogadores.some((j) => j.nome === "Ana" && j.presenca === "online"));
  mesa.fechar();
});

test("CEN-07 · link do jogo abre a tela de entrar com o código e o perfil guardado", async ({
  page,
}) => {
  const primeiro = await criarJogoE2e();
  await page.goto(`/${primeiro}`);
  await campoNome(page).fill("Vó Maria");
  await page.getByRole("radio", { name: "Avatar 3" }).click();
  await entrar(page).click();
  await expect(aguardando(page)).toBeVisible();

  const segundo = await criarJogoE2e();
  await page.goto(`/${segundo}`);

  // o código no título do card (spec R1 §7.4, DJ-09: sem o display do código em cima do ENTRAR)
  await expect(
    page.getByRole("heading", { name: `ENTRAR NO JOGO · ${segundo}`, exact: true }),
  ).toBeVisible();
  await expect(campoNome(page)).toHaveValue("Vó Maria");
  await expect(page.getByRole("radio", { name: "Avatar 3" })).toBeChecked();
});

test("CEN-09 · CEN-10 · CEN-11 · inexistente, encerrado sem participar e apagado mostram a mesma mensagem", async ({
  page,
  browser,
}) => {
  const mensagem = (p: Page) => p.getByText(INEXISTENTE);

  // inexistente: digitado em `/`, continua na tela de entrar
  await page.goto("/");
  await page.getByRole("textbox", { name: "Código do jogo" }).fill("ZZZZZ");
  await entrar(page).click();
  await expect(mensagem(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Código do jogo" })).toHaveValue("ZZZZZ");

  // encerrado: quem não participou não vê nada do jogo
  const encerrado = await criarJogoE2e();
  const mesaEncerrada = await abrirMesa(encerrado);
  await mesaEncerrada.renomearJogo("Natal 2026");
  await mesaEncerrada.encerrar();
  mesaEncerrada.fechar();
  const estranho = await paginaDoAparelho(browser);
  await estranho.goto(`/${encerrado}`);
  await expect(mensagem(estranho)).toBeVisible();
  await expect(estranho.getByText("Natal 2026")).toHaveCount(0);
  await expect(campoNome(estranho)).toHaveCount(0);

  // apagado com a página aberta
  const apagado = await criarJogoE2e();
  const mesaApagada = await abrirMesa(apagado);
  await page.goto(`/${apagado}`);
  await expect(campoNome(page)).toBeVisible();
  await mesaApagada.apagar();
  await expect(mensagem(page)).toBeVisible();
  await expect(campoNome(page)).toHaveCount(0);
  mesaApagada.fechar();
});

test("CEN-12 · segundo celular com 'ana ' recebe o aviso de nome repetido", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await jogadorNaSala(browser, mesa, codigo, "Ana");

  const outro = await paginaDoAparelho(browser);
  await outro.goto(`/${codigo}`);
  await campoNome(outro).fill("ana ");
  await entrar(outro).click();

  await expect(outro.getByText(nomeEmUso("ana"))).toBeVisible();
  await expect(aguardando(outro)).toHaveCount(0);
  expect(mesa.retrato().pedidos).toEqual([]);
  mesa.fechar();
});

test("CEN-14 · fechar e reabrir o link volta direto para o jogo", async ({ page }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await entrarNoJogo(page, codigo, "Pedro");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Pedro"));
  await mesa.aceitar("Pedro");
  await expect(online(page)).toBeVisible();
  const id = mesa.idDe("Pedro");

  await page.close();
  await mesa.esperar((r) =>
    r.jogadores.some((j) => j.participacaoId === id && j.presenca === "offline"),
  );
  const reaberta = await page.context().newPage();
  await reaberta.goto(`/${codigo}`);

  await expect(online(reaberta)).toBeVisible();
  await expect(tecla(reaberta, "Menu de Pedro")).toBeVisible();
  await expect(campoNome(reaberta)).toHaveCount(0);
  await mesa.esperar((r) =>
    r.jogadores.some((j) => j.participacaoId === id && j.presenca === "online"),
  );
  expect(mesa.retrato().pedidos).toEqual([]);
  expect(mesa.retrato().jogadores).toHaveLength(1);
  mesa.fechar();
});

test("CEN-15 · com a Tia Rosa antiga tirada, outro celular entra como Tia Rosa; sem tirar, nome repetido", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await jogadorNaSala(browser, mesa, codigo, "Tia Rosa");
  const antiga = mesa.idDe("Tia Rosa");

  const doFilho = await paginaDoAparelho(browser);
  await doFilho.goto(`/${codigo}`);
  await campoNome(doFilho).fill("Tia Rosa");
  await entrar(doFilho).click();
  await expect(doFilho.getByText(nomeEmUso("Tia Rosa"))).toBeVisible();
  expect(mesa.retrato().pedidos).toEqual([]);

  await mesa.tirar("Tia Rosa");
  await entrar(doFilho).click();

  await expect(aguardando(doFilho)).toBeVisible();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Tia Rosa"));
  expect(mesa.idDe("Tia Rosa")).not.toBe(antiga);
  await mesa.aceitar("Tia Rosa");
  await expect(online(doFilho)).toBeVisible();
  mesa.fechar();
});

test("CEN-16 · sair do jogo volta para a tela de entrar; entrar como outra pessoa faz um pedido novo", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  const tokenDoPedro = await lerToken(page);

  await abrirMenu(page);
  await noMenu(page, "SAIR DO JOGO").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "SAIR", exact: true }).click();

  await expect(campoNome(page)).toHaveValue("Pedro");
  await mesa.esperar((r) => !r.jogadores.some((j) => j.nome === "Pedro"));

  await page.getByRole("button", { name: OUTRA_PESSOA }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "TROCAR", exact: true }).click();

  await expect(campoNome(page)).toHaveValue("");
  await expect(page.getByRole("button", { name: OUTRA_PESSOA })).toHaveCount(0);
  expect(await lerToken(page)).not.toBe(tokenDoPedro);
  await campoNome(page).fill("Tia Rosa");
  await entrar(page).click();
  await expect(aguardando(page)).toBeVisible();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Tia Rosa"));
  mesa.fechar();
});

test("CEN-19 · tirado vê Você saiu do jogo", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Zeca");

  await mesa.tirar("Zeca");

  await expect(aviso(page, "Você saiu do jogo")).toBeVisible();
  await expect(campoNome(page)).toHaveValue("Zeca");
  // pedir de novo pelo mesmo celular vira um pedido novo
  await entrar(page).click();
  await expect(aguardando(page)).toBeVisible();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Zeca"));
  mesa.fechar();
});

test("CEN-62 · recusado vê o aviso e pode tentar de novo", async ({ page }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await entrarNoJogo(page, codigo, "Fulano");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Fulano"));

  await mesa.recusar("Fulano");

  await expect(aviso(page, "O organizador não aceitou sua entrada")).toBeVisible();
  await expect(campoNome(page)).toHaveValue("Fulano");
  await entrar(page).click();
  await expect(aguardando(page)).toBeVisible();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Fulano"));
  mesa.fechar();
});

test("com o localStorage lançando, o celular entra e joga; recarregar é um celular novo", async ({
  page,
  browser,
}) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await prepararSonda(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => {
        throw new DOMException("bloqueado", "SecurityError");
      },
    });
  });
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);

  await entrarNoJogo(page, codigo, "Ana");
  // a prova de que o bloqueio valeu nesta página
  const acesso = await page.evaluate(() => {
    try {
      return typeof window.localStorage;
    } catch (erro) {
      return (erro as Error).name;
    }
  });
  expect(acesso).toBe("SecurityError");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.aceitar("Ana");
  await expect(online(page)).toBeVisible();

  // a rodada pede dois escalados: o segundo é um celular comum
  await jogadorNaSala(browser, mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  // chamado antes do `jogar`, para não perder o amarelo
  const amarelo = noBotao(page, "ESPERA");
  await mesa.jogar();
  await amarelo;
  await noBotao(page, "JÁ!");
  await tocarBotao(page);
  const id = mesa.idDe("Ana");
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");

  // sem armazenamento o app não tem como lembrar: token novo, sem perfil
  await page.reload();
  await expect(page.getByRole("heading", { name: "ENTRAR NO JOGO" })).toBeVisible();
  await expect(campoNome(page)).toHaveValue("");
  expect(erros).toEqual([]);
  mesa.fechar();
});
