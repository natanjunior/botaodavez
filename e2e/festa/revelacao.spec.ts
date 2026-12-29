/**
 * CEN-43 de ponta a ponta (spec R1 §8): a mesa e o telão de verdade (abas do mesmo navegador) e
 * três celulares. A Ana toca no verde, o Pedro encosta no amarelo e a Bia não toca. A pausa da
 * revelação é a de verdade (`PAUSA_REVELACAO_MS`, 1500 ms), sem o encurtamento da sonda.
 */
import { expect, type Page } from "@playwright/test";
import { noBotao } from "../comum/apoio-jogo.ts";
import {
  abrirMesaNaPagina,
  entrarComoOrganizador,
  linkDoTelaoE2e,
  test,
} from "../comum/apoio-mesa.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { observar } from "../comum/observador.ts";
import { linhaDoCard, minhaLinha, tecla, titulo } from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

/** A pausa da revelação de verdade (`PAUSA_REVELACAO_MS` do `useRevelacao.ts`). */
const PAUSA_REAL = { pausaRevelacaoMs: 1500 };

/** O que o telão tem de mostrar a pausa, no mínimo (a de verdade é 1,5 s; folga para o quadro). */
const PAUSA_MINIMA_MS = 1200;

/** A Bia não toca: o verde dela dura 10 s, mais o amarelo e a folga do CI. */
const PRAZO_SEM_TOQUE_MS = 20_000;

/** Um tempo como o display o escreve: `0,312`. */
const UM_TEMPO = /\d,\d{3}/g;

const emSegundos = (ms: number) => (ms / 1000).toFixed(3).replace(".", ",");

/** Os tempos diferentes no card da rodada do celular (o mesmo tempo pode estar na linha e na ordem). */
async function temposNoCard(page: Page): Promise<string[]> {
  const texto = await page.locator(".card-rodada").innerText();
  return [...new Set(texto.match(UM_TEMPO) ?? [])];
}

/**
 * Quanto tempo o título do telão mostrou "E O VENCEDOR É…", medido no relógio da página (do
 * primeiro quadro com o texto ao primeiro sem ele). Chame antes de a rodada fechar.
 */
function medirPausa(telao: Page): Promise<number> {
  return telao.evaluate(async () => {
    const texto = () => document.querySelector(".mensagem-titulo")?.textContent ?? "";
    const quadro = () => new Promise(requestAnimationFrame);
    while (texto() !== "E O VENCEDOR É…") await quadro();
    const inicio = performance.now();
    while (texto() === "E O VENCEDOR É…") await quadro();
    return performance.now() - inicio;
  });
}

test("CEN-43 · telão, mesa e 3 celulares: um vence, um queima, um não aperta; revelação com a pausa real", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const mesa = await pessoa(browser, "mesa", PAUSA_REAL);
  await entrarComoOrganizador(mesa);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(mesa, codigo);
  const link = await linkDoTelaoE2e(codigo);
  const telao = await mesa.context().newPage();
  await telao.goto(link);
  await expect(telao.getByRole("img", { name: /^QR code para entrar em / })).toBeVisible();
  await mesa.bringToFront();
  const observador = await observar(codigo);
  try {
    const celulares: Page[] = [];
    for (const nome of ["Ana", "Pedro", "Bia"]) {
      const page = await pessoa(browser, "celular", PAUSA_REAL);
      await celularEntra(page, codigo, nome);
      await mesaAceita(mesa, nome);
      await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
      celulares.push(page);
    }
    const [ana, pedro, bia] = celulares as [Page, Page, Page];
    const idAna = observador.retrato().jogadores.find((j) => j.nome === "Ana")?.participacaoId;

    for (const nome of ["Ana", "Pedro", "Bia"]) await tecla(mesa, `ESCALAR ${nome}`).click();
    await expect(tecla(mesa, "JOGAR")).not.toHaveAttribute("aria-disabled", "true");
    const queimar = noBotao(pedro, "ESPERA", { tocar: true });
    const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
    const amareloBia = noBotao(bia, "ESPERA");
    await tecla(mesa, "JOGAR").click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    const pausa = medirPausa(telao);
    await Promise.all([queimar, anaToca, amareloBia]);
    await expect(tecla(pedro, "QUEIMOU!")).toBeVisible();

    // a Bia não toca: a rodada fecha no fim do verde dela, e o telão revela com a pausa real
    const fechada = await observador.esperar(
      (r) => r.rodada?.estado === "fechada",
      PRAZO_SEM_TOQUE_MS,
    );
    const resultado = fechada.rodada?.resultado;
    expect(resultado?.vencedores).toEqual([idAna]);
    const daAna = idAna === undefined ? undefined : fechada.rodada?.respostas[idAna];
    if (daAna?.tipo !== "tempo") throw new Error("A Ana não tem tempo");
    const tempoAna = emSegundos(daAna.ms);
    expect(await pausa).toBeGreaterThanOrEqual(PAUSA_MINIMA_MS);

    // o telão: a frase com o tempo do vencedor; a ordem sem tempo nenhum, QUEIMOU e NÃO APERTOU
    // com o sinal
    await expect(titulo(telao)).toHaveText("ANA VENCEU!");
    const ordemTelao = telao.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true });
    await expect(ordemTelao.getByRole("listitem")).toHaveCount(3);
    expect((await ordemTelao.innerText()).match(UM_TEMPO)).toBeNull();
    await expect(ordemTelao.getByRole("listitem").nth(1)).toContainText("Pedro");
    await expect(ordemTelao.getByRole("listitem").nth(1)).toContainText(/queimou/i);
    await expect(ordemTelao.getByRole("listitem").nth(2)).toContainText("Bia");
    await expect(ordemTelao.getByRole("listitem").nth(2)).toContainText(/não apertou/i);

    // a mesa: todos, com o tempo de quem tem tempo
    await expect(titulo(mesa)).toHaveText("ANA VENCEU!");
    const ordemMesa = mesa.getByRole("list", { name: "ORDEM DE CHEGADA", exact: true });
    await expect(ordemMesa.getByRole("listitem")).toHaveCount(3);
    await expect(ordemMesa).toContainText(tempoAna);
    await expect(ordemMesa).toContainText("QUEIMOU");
    await expect(ordemMesa).toContainText("NÃO APERTOU");

    // cada celular: só o próprio tempo e o do vencedor
    await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
    await expect(minhaLinha(ana)).toContainText(tempoAna);
    expect(await temposNoCard(ana)).toEqual([tempoAna]);
    for (const page of [pedro, bia]) {
      await expect(linhaDoCard(page)).toHaveText(`ANA VENCEU! ${tempoAna}`);
      expect(await temposNoCard(page)).toEqual([tempoAna]);
    }
    await expect(tecla(bia, "NÃO APERTOU")).toBeVisible();
  } finally {
    observador.fechar();
  }
});
