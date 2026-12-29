/** O fim da rodada no celular: revelação, vencedor, ninguém, empate, jogar outra vez e fim de jogo. */
import { type Browser, expect, type Page } from "@playwright/test";
import {
  jogadorNaSala,
  lerSonda,
  noBotao,
  test,
  tocarBotao,
  tocarDepoisDoVencedor,
} from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "../comum/mesa.ts";
import { esperarVerde, linhaDoCard, minhaLinha, tecla, titulo } from "../comum/seletores.ts";

// dois celulares com o relógio da rodada: no WebKit com a máquina carregada passa dos 30 s (o
// `test.slow(condição)` no topo do arquivo não pega: vai num `beforeEach`, Ruling 31)
test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "dois WebKit e o relógio da rodada");
});

const linhaDa = (page: Page, lista: string, nome: string) =>
  page.getByRole("list", { name: lista }).getByRole("listitem").filter({ hasText: nome });

/** `312` → `"0,312"`, como o display mostra. */
const emSegundos = (ms: number) => (ms / 1000).toFixed(3).replace(".", ",");

/**
 * Vigia, dentro da página, o título da revelação ("E O VENCEDOR É…", ou "E O RESULTADO É…" quando
 * ninguém venceu ou deu empate, J-13): a pausa do e2e é de 300 ms, e tanto um `expect` de fora
 * quanto a espera por quadro podem perdê-la numa máquina carregada. O `MutationObserver` vê a
 * mudança no DOM. Chame (e espere) **antes** da resposta que fecha a rodada; a função devolvida
 * espera até o título ter aparecido.
 */
async function vigiarARevelacao(
  page: Page,
  texto: "E O VENCEDOR É…" | "E O RESULTADO É…" = "E O VENCEDOR É…",
): Promise<() => Promise<unknown>> {
  await page.evaluate((esperado) => {
    const observador = new MutationObserver(() => {
      const achou = [...document.querySelectorAll(".mensagem-titulo")].some(
        (el) => el.textContent === esperado,
      );
      if (!achou) return;
      document.body.dataset.viuARevelacao = "sim";
      observador.disconnect();
    });
    observador.observe(document.body, { childList: true, subtree: true, characterData: true });
  }, texto);
  return () => expect(page.locator("body[data-viu-a-revelacao]")).toHaveCount(1);
}

/** Ana e Pedro na sala, em celulares próprios. */
async function anaEPedroNaSala(browser: Browser): Promise<{
  codigo: string;
  mesa: Mesa;
  ana: Page;
  pedro: Page;
}> {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorNaSala(browser, mesa, codigo, "Pedro");
  return { codigo, mesa, ana, pedro };
}

/** Uma rodada de Ana e Pedro em que a Ana toca no verde e o Pedro queima: a Ana vence sozinha. */
async function anaVence(mesa: Mesa, ana: Page, pedro: Page): Promise<void> {
  const queimar = noBotao(pedro, "ESPERA", { tocar: true });
  const ganhar = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
  await mesa.jogar();
  await queimar;
  await ganhar;
  await mesa.esperar((r) => r.rodada?.resultado?.tipo === "vencedor");
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
}

test("CEN-43 · revelação mostra E O VENCEDOR É…, depois o vencedor, o tempo e o confete", async ({
  browser,
}) => {
  const { codigo, mesa, ana, pedro } = await anaEPedroNaSala(browser);
  const zeca = await jogadorRobo(codigo, "Zeca");
  zeca.pedir();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Zeca"));
  await mesa.aceitar("Zeca");
  await mesa.escalar(["Ana", "Pedro", "Zeca"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");

  // a Ana toca no mesmo quadro em que vê o JÁ!; o Pedro, quando o relógio da página dele passou
  // do tempo dela desde o JÁ! dele (ganha o menor tempo medido em cada celular, não quem toca antes)
  const anaToca = noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
  await mesa.jogar();
  const rodadaId = mesa.retrato().rodada?.id ?? "";
  await anaToca;
  const idAna = mesa.idDe("Ana");
  const idPedro = mesa.idDe("Pedro");
  const soAna = await mesa.esperar((r) => r.rodada?.respostas[idAna]?.tipo === "tempo");
  const daAna = soAna.rodada?.respostas[idAna];
  if (daAna?.tipo !== "tempo") throw new Error("Sem o tempo da Ana");
  await tocarDepoisDoVencedor(pedro, daAna.ms, { prazoMs: 15_000 });
  const comOsDois = await mesa.esperar(
    (r) =>
      r.rodada?.respostas[idAna]?.tipo === "tempo" && r.rodada.respostas[idPedro]?.tipo === "tempo",
  );
  const respostaDa = (id: string) => {
    const resposta = comOsDois.rodada?.respostas[id];
    return resposta?.tipo === "tempo" ? resposta.ms : Number.NaN;
  };
  const msAna = respostaDa(idAna);
  const msPedro = respostaDa(idPedro);
  expect(msAna).toBeLessThan(msPedro);

  // a resposta do Zeca fecha a rodada: a revelação vem depois dela
  const revelacoes = await Promise.all([vigiarARevelacao(ana), vigiarARevelacao(pedro)]);
  // o Zeca perde do Pedro por pouco: o tempo dele já passou, e o anti-trapaça (S-05) não o segura
  zeca.responder(rodadaId, { tipo: "tempo", ms: Math.min(msPedro + 50, 10_000) });
  await Promise.all(revelacoes.map((viu) => viu()));
  const fechado = await mesa.esperar((r) => r.rodada?.resultado?.tipo === "vencedor");
  expect(fechado.rodada?.resultado?.vencedores).toEqual([idAna]);

  // os dois veem o vencedor com o tempo dele
  for (const page of [ana, pedro]) {
    await expect(linhaDa(page, "ORDEM DE CHEGADA", "Ana").locator(".lista-valor")).toHaveCount(1);
    await expect.poll(async () => (await lerSonda(page)).confetes).toBeGreaterThanOrEqual(1);
  }
  // quem ganhou vê VOCÊ GANHOU! e o tempo na minha linha, sem a linha ANA VENCEU! (N14)
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  await expect(linhaDoCard(ana)).toHaveCount(0);
  await expect(minhaLinha(ana)).toContainText(emSegundos(msAna));
  await expect.poll(async () => (await lerSonda(ana)).sons).toContain("ganhou");

  // o Pedro perdeu, vê o vencedor numa linha, o tempo dele e não o do Zeca (D-26)
  await expect(linhaDoCard(pedro)).toHaveText(`ANA VENCEU! ${emSegundos(msAna)}`);
  await expect(tecla(pedro, "PERDEU · 2º")).toBeVisible();
  await expect(minhaLinha(pedro)).toContainText(emSegundos(msPedro));
  await expect(linhaDa(pedro, "ORDEM DE CHEGADA", "Zeca")).toBeVisible();
  await expect(linhaDa(pedro, "ORDEM DE CHEGADA", "Zeca").locator(".lista-valor")).toHaveCount(0);
  expect((await lerSonda(pedro)).sons).not.toContain("ganhou");
  zeca.fechar();
  mesa.fechar();
});

test("CEN-44 · o resultado fica até a mesa escalar de novo", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroNaSala(browser);
  await mesa.escalar(["Ana", "Pedro"]);
  await anaVence(mesa, ana, pedro);

  // chegam outros retratos (a mesa renomeia o jogo) e o resultado fica: sem espera fixa (D-93), o
  // retrato do nome novo é o momento sabido depois do fim da rodada
  await mesa.renomearJogo("Natal 2026");
  await expect(ana.getByText("Natal 2026").first()).toBeVisible();
  await expect(minhaLinha(ana)).toBeVisible();
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();

  // a mesa escala de novo (outra escalação): o resultado sai
  await mesa.escalar(["Pedro", "Ana"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  await expect(tecla(ana, "VOCÊ GANHOU!")).toHaveCount(0);
  await expect(ana.getByRole("list", { name: "ORDEM DE CHEGADA" })).toHaveCount(0);
  mesa.fechar();
});

test("CEN-45 · ninguém venceu", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroNaSala(browser);
  await mesa.escalar(["Ana", "Pedro"]);

  // os dois queimam no amarelo
  const revelacoes = await Promise.all(
    [ana, pedro].map((page) => vigiarARevelacao(page, "E O RESULTADO É…")),
  );
  const queimadas = [ana, pedro].map((page) => noBotao(page, "ESPERA", { tocar: true }));
  await mesa.jogar();
  await Promise.all(queimadas);
  await mesa.esperar((r) => r.rodada?.resultado?.tipo === "ninguem");
  await Promise.all(revelacoes.map((viu) => viu()));

  for (const page of [ana, pedro]) {
    await expect(linhaDoCard(page)).toHaveText("NINGUÉM VENCEU");
    await expect(tecla(page, "QUEIMOU!")).toBeVisible();
    await expect(linhaDa(page, "ORDEM DE CHEGADA", "Ana")).toContainText("QUEIMOU");
    await expect(linhaDa(page, "ORDEM DE CHEGADA", "Pedro")).toContainText("QUEIMOU");
    // sem vencedor, sem festa. Sem espera fixa (D-93): o fim da pausa e o `aoRevelar` são o mesmo
    // tique (`useRevelacao`), e o título só aparece depois da pausa (nela a tela mostra "E O
    // VENCEDOR É…", visto acima); com o título na tela, os sons da revelação já tocaram
    const sonda = await lerSonda(page);
    expect(sonda.confetes).toBe(0);
    expect(sonda.sons).not.toContain("ganhou");
  }
  mesa.fechar();
});

test("CEN-46 · empate pendente e depois dividido", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await jogadorRobo(codigo, "Pedro");
  pedro.pedir();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Pedro"));
  await mesa.aceitar("Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");

  await mesa.jogar();
  const rodadaId = mesa.retrato().rodada?.id ?? "";
  await esperarVerde(ana);
  await tocarBotao(ana);
  // a mesa lê o tempo da Ana, e o Pedro responde o mesmo
  const idAna = mesa.idDe("Ana");
  const comAna = await mesa.esperar((r) => r.rodada?.respostas[idAna]?.tipo === "tempo");
  const resposta = comAna.rodada?.respostas[idAna];
  const ms = resposta?.tipo === "tempo" ? resposta.ms : 0;
  const viuARevelacao = await vigiarARevelacao(ana, "E O RESULTADO É…");
  pedro.responder(rodadaId, { tipo: "tempo", ms });
  await mesa.esperar((r) => r.empate !== null);
  await viuARevelacao();

  await expect(linhaDoCard(ana)).toHaveText("EMPATE! O organizador vai decidir");
  // sem espera fixa (D-93): o fim da pausa e o `aoRevelar` são o mesmo tique (`useRevelacao`), e
  // o título só aparece depois da pausa (nela, "E O VENCEDOR É…", visto acima): já tocou o que
  // a revelação tocaria
  expect((await lerSonda(ana)).sons).not.toContain("ganhou");

  await mesa.dividir();

  // a Ana é uma das empatadas: VOCÊ GANHOU!, sem a linha dos vencedores (N14)
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  await expect(linhaDoCard(ana)).toHaveCount(0);
  await expect.poll(async () => (await lerSonda(ana)).sons).toContain("ganhou");
  pedro.fechar();
  mesa.fechar();
});

test("CEN-49 · jogar outra vez começa a rodada nova", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroNaSala(browser);
  await mesa.escalar(["Ana", "Pedro"]);
  await anaVence(mesa, ana, pedro);
  const primeira = mesa.retrato().rodada?.id;
  await expect(ana.locator(".card-rodada-titulo", { hasText: "RODADA 1" })).toBeVisible();

  // a mesa joga de novo, com os mesmos escalados
  const amarelos = [ana, pedro].map((page) => noBotao(page, "ESPERA"));
  await mesa.jogar();
  await Promise.all(amarelos);

  expect(mesa.retrato().rodada?.id).not.toBe(primeira);
  for (const page of [ana, pedro]) {
    await expect(page.locator(".card-rodada-titulo", { hasText: "RODADA 2" })).toBeVisible();
    await expect(page.getByRole("list", { name: "ORDEM DE CHEGADA" })).toHaveCount(0);
  }
  await esperarVerde(ana);
  mesa.fechar();
});

test("CEN-54 · FIM DE JOGO com a minha linha destacada", async ({ browser }) => {
  const { mesa, ana, pedro } = await anaEPedroNaSala(browser);
  await mesa.escalar(["Ana", "Pedro"]);
  await anaVence(mesa, ana, pedro);

  await mesa.encerrar();

  for (const page of [ana, pedro]) {
    await expect(titulo(page)).toHaveText("FIM DE JOGO!");
    await expect(page.getByRole("list", { name: "PLACAR" }).getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "VOLTAR AO INÍCIO" })).toBeVisible();
  }
  // o placar de vitórias: Ana em 1º, com 1 vitória
  await expect(linhaDa(ana, "PLACAR", "Ana")).toContainText("1º");
  await expect(linhaDa(ana, "PLACAR", "Ana")).toContainText("1 vitória");
  await expect(linhaDa(pedro, "PLACAR", "Pedro")).toContainText("0 vitórias");
  // cada celular destaca a própria linha
  await expect(linhaDa(ana, "PLACAR", "Ana")).toHaveClass(/lista-destaque/);
  await expect(linhaDa(ana, "PLACAR", "Pedro")).not.toHaveClass(/lista-destaque/);
  await expect(linhaDa(pedro, "PLACAR", "Pedro")).toHaveClass(/lista-destaque/);
  await expect(linhaDa(pedro, "PLACAR", "Ana")).not.toHaveClass(/lista-destaque/);
  // o melhor tempo da noite é o da Ana
  await expect(linhaDa(pedro, "MELHOR TEMPO DA NOITE", "Ana")).toBeVisible();
  mesa.fechar();
});
