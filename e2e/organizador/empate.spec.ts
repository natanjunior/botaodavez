/**
 * O empate na mesa de verdade (CEN-46, 47, 48; D-75): dois robôs com o mesmo tempo, e a mesa decide
 * pelas teclas DESEMPATAR e OS DOIS GANHAM; o espaço não decide nada.
 */
import { expect, type Page } from "@playwright/test";
import {
  abrirTelao,
  entrarPelaMesa,
  jogarCom,
  linkDoTelaoE2e,
  mesaNova,
  test,
} from "../comum/apoio-mesa.ts";
import type { Robo } from "../comum/robo.ts";
import { apoio, escalados, tecla, titulo } from "../comum/seletores.ts";

/** A linha do jogador no PLACAR da mesa (rótulo VITÓRIAS · MELHOR TEMPO). */
const noPlacar = (page: Page, nome: string) =>
  page
    .getByRole("list", { name: "VITÓRIAS · MELHOR TEMPO", exact: true })
    .getByRole("listitem")
    .filter({ has: page.getByTitle(nome, { exact: true }) });

/** Ana e Pedro na mesa; uma rodada em que os dois fazem 0,287 e a mesa mostra o EMPATE!. */
async function empateDeAnaEPedro(
  page: Page,
  codigo: string,
  outros: readonly Robo[] = [],
): Promise<{ ana: Robo; pedro: Robo }> {
  const ana = await entrarPelaMesa(page, codigo, "Ana");
  const pedro = await entrarPelaMesa(page, codigo, "Pedro");
  await jogarCom(page, ["Ana", "Pedro", ...outros.map((r) => r.nome)]);
  await ana.responder({ tipo: "tempo", ms: 287 });
  await pedro.responder({ tipo: "tempo", ms: 287 });
  for (const r of outros) await r.responder({ tipo: "tempo", ms: 400 });
  await expect(titulo(page)).toHaveText("EMPATE!");
  await expect(apoio(page)).toHaveText("Ana e Pedro");
  return { ana, pedro };
}

test("CEN-46, 47 · empate, DESEMPATAR só com os dois e o resultado do desempate na mesa e no telão", async ({
  page,
  context,
}) => {
  const codigo = await mesaNova(page);
  const telao = await abrirTelao(context, await linkDoTelaoE2e(codigo));
  // a Bia joga a rodada e chega depois: fica fora do desempate
  const bia = await entrarPelaMesa(page, codigo, "Bia");
  const { ana, pedro } = await empateDeAnaEPedro(page, codigo, [bia]);

  await expect(tecla(page, "DESEMPATAR")).toBeVisible();
  await expect(tecla(page, "OS DOIS GANHAM")).toBeVisible();
  await expect(titulo(telao)).toHaveText("EMPATE!");

  await tecla(page, "DESEMPATAR").click();

  await expect(page.getByRole("heading", { level: 2, name: "DESEMPATE" })).toBeVisible();
  await expect(tecla(page, "PARAR")).toBeVisible();
  await expect(escalados(page).getByRole("listitem")).toHaveCount(2);
  await expect(escalados(page).getByTitle("Ana", { exact: true })).toBeVisible();
  await expect(escalados(page).getByTitle("Pedro", { exact: true })).toBeVisible();
  await expect(escalados(page).getByTitle("Bia", { exact: true })).toHaveCount(0);

  await pedro.responder({ tipo: "tempo", ms: 350 });
  await ana.responder({ tipo: "tempo", ms: 250 });

  await expect(titulo(page)).toHaveText("ANA VENCEU!");
  await expect(titulo(telao)).toHaveText("ANA VENCEU!");
  await expect(noPlacar(page, "Ana")).toContainText("1 vitória");
  await expect(noPlacar(page, "Pedro")).toContainText("0 vitórias");
});

test("CEN-48 · OS DOIS GANHAM soma uma vitória a cada um no placar", async ({ page }) => {
  const codigo = await mesaNova(page);
  await empateDeAnaEPedro(page, codigo);
  await expect(noPlacar(page, "Ana")).toContainText("0 vitórias");

  await tecla(page, "OS DOIS GANHAM").click();

  await expect(titulo(page)).toHaveText("ANA E PEDRO VENCERAM!");
  await expect(noPlacar(page, "Ana")).toContainText("1 vitória");
  await expect(noPlacar(page, "Pedro")).toContainText("1 vitória");
  await expect(tecla(page, "DESEMPATAR")).toHaveCount(0);
  await expect(tecla(page, "OS DOIS GANHAM")).toHaveCount(0);
});

test("D-75 · com empate pendente, o espaço não joga", async ({ page }) => {
  const codigo = await mesaNova(page);
  const { ana } = await empateDeAnaEPedro(page, codigo);
  const antes = await ana.esperar(() => true);
  const rodadaDoEmpate = antes.tipo === "jogo" ? antes.rodada?.id : undefined;
  expect(rodadaDoEmpate).toBeDefined();
  const outraVez = tecla(page, "JOGAR OUTRA VEZ");
  await expect(outraVez).toHaveAccessibleDescription("Jogar de novo deixa o empate sem vencedor.");
  // o foco solto do clique no JOGAR ficou no `main`, longe de qualquer tecla
  await expect(page.locator("main")).toBeFocused();

  await page.keyboard.press("Space");

  // sem espera fixa (D-93): um comando sabido mandado pela própria página da mesa (renomear o
  // jogo) e o retrato dele. O servidor processa as mensagens de um socket em ordem: um `jogar`
  // do espaço, se tivesse saído antes pelo mesmo socket, teria chegado antes. Nada de robô
  // mandando o comando: ele fala por outro socket e passaria na frente de um `jogar` no caminho
  await page.getByRole("button", { name: "RENOMEAR", exact: true }).click();
  await page.getByRole("textbox", { name: "NOME DO JOGO" }).fill("Ceia");
  await page.getByRole("button", { name: "SALVAR", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ceia", exact: true })).toBeVisible();
  // o robô só ouve: o retrato com o nome novo diz que o servidor já passou do espaço
  const depois = await ana.esperar((r) => r.tipo === "jogo" && r.nomeJogo === "Ceia");
  await expect(tecla(page, "PARAR")).toHaveCount(0);
  await expect(titulo(page)).toHaveText("EMPATE!");
  await expect(tecla(page, "DESEMPATAR")).toBeVisible();
  // o servidor também não viu rodada nova: a do robô segue a do empate, pendente
  const rodada = depois.tipo === "jogo" ? depois.rodada : null;
  expect(rodada?.id).toBe(rodadaDoEmpate);
  expect(rodada?.estado).toBe("fechada");
  expect(rodada?.resultado?.empate).toBe("pendente");
});
