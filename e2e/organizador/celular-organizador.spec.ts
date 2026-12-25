/**
 * O organizador jogando pelo celular (CEN-23, 63; RN-67): com a sessão dele no aparelho, entra no
 * próprio jogo sem pedido e joga como qualquer jogador. A mesa é a mesa robô da E4: os projetos
 * deste arquivo são de celular.
 */
import { expect } from "@playwright/test";
import { prepararSonda, tocarBotao } from "../jogador/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e } from "../jogador/mesa.ts";
import { entrarComoOrganizador, test } from "./apoio-mesa.ts";
import { criarRobo } from "./robo.ts";

/** O verde sai do relógio do celular (1,5 s de amarelo); com vários WebKit o quadro atrasa. */
const PRAZO_DO_VERDE_MS = 8000;

// o login, o jogo e o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "WebKit e o relógio da rodada");
});

test("CEN-23, 63 · celular com a sessão do organizador entra no próprio jogo sem pedido, é escalado e joga", async ({
  page,
}) => {
  await entrarComoOrganizador(page);
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await prepararSonda(page);
  await page.goto(`/${codigo}`);
  await page.getByRole("textbox", { name: "NOME" }).fill("Natan");

  // a espera começa antes do ENTRAR: olha cada retrato da mesa até o Natan estar entre os jogadores
  let passouPorPedidos = false;
  const naSala = mesa.esperar((r) => {
    passouPorPedidos ||= r.pedidos.some((p) => p.nome === "Natan");
    return r.jogadores.some((j) => j.nome === "Natan");
  });
  await page.getByRole("button", { name: "ENTRAR", exact: true }).click();
  await naSala;

  // entrou direto, sem ninguém aceitar (CEN-63)
  expect(passouPorPedidos).toBe(false);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();

  const bia = await criarRobo(codigo, "Bia");
  await bia.pedir();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Bia"));
  await mesa.aceitar("Bia");

  // o organizador escala a si mesmo e joga (CEN-23)
  await mesa.escalar(["Natan", "Bia"]);
  await expect(page.locator(".mensagem-titulo")).toHaveText("VOCÊ FOI ESCALADO!");
  await mesa.jogar();
  await expect(page.getByRole("button", { name: "JÁ!", exact: true })).toBeVisible({
    timeout: PRAZO_DO_VERDE_MS,
  });
  await tocarBotao(page);

  await expect(page.getByRole("button", { name: "APERTOU", exact: true })).toBeVisible();
  const id = mesa.idDe("Natan");
  await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
  mesa.fechar();
});
