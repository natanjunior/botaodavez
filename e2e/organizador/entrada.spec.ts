/** Entrar e sair da mesa (CEN-01, D-78), com o falso do Auth. */
import { expect, type Page } from "@playwright/test";
import { entrarComoOrganizador, test } from "../comum/apoio-mesa.ts";
import { EMAIL_E2E, SENHA_E2E } from "../comum/constantes.ts";
import { instalarFalsoAuth } from "../comum/falsoAuth.ts";
import { criarJogoE2e } from "../comum/mesa.ts";

const telaDeLogin = (page: Page) =>
  page.getByRole("heading", { name: "ENTRAR COMO ORGANIZADOR", exact: true });

const meusJogos = (page: Page) => page.getByRole("heading", { name: "MEUS JOGOS", exact: true });

/** Preenche o formulário e aperta ENTRAR, sem dizer onde se vai parar. */
async function preencherLogin(page: Page, senha: string): Promise<void> {
  await page.getByRole("textbox", { name: "E-MAIL" }).fill(EMAIL_E2E);
  await page.getByLabel("SENHA", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "ENTRAR", exact: true }).click();
}

test("CEN-01 · entrar com e-mail e senha mostra Meus jogos", async ({ page }) => {
  await instalarFalsoAuth(page.context());
  await page.goto("/mesa");
  await expect(telaDeLogin(page)).toBeVisible();

  await preencherLogin(page, SENHA_E2E);

  await expect(meusJogos(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "NOVO JOGO", exact: true })).toBeVisible();
  await expect(telaDeLogin(page)).toHaveCount(0);
});

test("CEN-01 · senha errada mostra E-mail ou senha não conferem.", async ({ page }) => {
  await instalarFalsoAuth(page.context());
  await page.goto("/mesa");

  await preencherLogin(page, `${SENHA_E2E}-errada`);

  // pela peça: o `Aviso` repete o texto na região viva logo depois, e o `getByText` acharia os dois
  await expect(
    page.locator(".aviso-texto", { hasText: "E-mail ou senha não conferem." }),
  ).toBeVisible();
  await expect(telaDeLogin(page)).toBeVisible();
  await expect(meusJogos(page)).toHaveCount(0);
});

test("D-78 · SAIR volta ao login e só manda logout local", async ({ page }) => {
  const falso = await entrarComoOrganizador(page);

  // o SAIR do pé da sidebar pergunta antes (N11)
  await page.getByRole("button", { name: "SAIR", exact: true }).click();
  const janela = page.getByRole("alertdialog", { name: "Sair da conta neste aparelho?" });
  await janela.getByRole("button", { name: "SAIR", exact: true }).click();

  await expect(telaDeLogin(page)).toBeVisible();
  // a sessão saiu do aparelho: recarregar continua no login
  await page.reload();
  await expect(telaDeLogin(page)).toBeVisible();
  // nenhum logout sem `scope` ou com `scope=global`: os outros aparelhos ficam como estavam
  const escopos = falso.logouts.map((query) => new URLSearchParams(query).get("scope"));
  expect(escopos.filter((escopo) => escopo !== "local")).toEqual([]);
});

test("D-78 · /mesa/<codigo> sem sessão mostra o login e, depois de entrar, a mesma mesa", async ({
  page,
}) => {
  const codigo = await criarJogoE2e();
  await instalarFalsoAuth(page.context());
  await page.goto(`/mesa/${codigo}`);
  await expect(telaDeLogin(page)).toBeVisible();

  await preencherLogin(page, SENHA_E2E);

  await expect(page.getByRole("heading", { level: 2, name: /^RODADA/ })).toBeVisible();
  await expect(
    page.getByRole("img", { name: `Código do jogo: ${[...codigo].join(" ")}` }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/mesa/${codigo}$`));
});
