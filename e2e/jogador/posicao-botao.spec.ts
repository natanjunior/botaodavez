/**
 * O botão da rodada do celular inteiro na primeira tela e parado em todos os estados (spec R1 §8):
 * em cada estado, `scrollY` 0, o botão dentro da janela e o mesmo retângulo da sala sem escalação.
 */
import { expect, type Page } from "@playwright/test";
import { entrarNoJogo, noBotao, prepararSonda, test, tocarBotao } from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "../comum/mesa.ts";
import { controlarRede, type Rede } from "../comum/rede.ts";
import { criarRobo, fecharRobos, type Robo } from "../comum/robo.ts";
import { esperarVerde } from "../comum/seletores.ts";
import {
  conferirBotao,
  conferirRetangulo,
  medirBotao,
  type Retangulo,
} from "./estadosDoCelular.ts";

const TAMANHOS = [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 412, height: 780 },
];

/** O celular do teste. */
const EU = "Ana";

/** A pausa da revelação longa o bastante para medir o "E O VENCEDOR É…". */
const PAUSA_REVELACAO_MS = 1500;

/** Até a página recém-aberta mandar o NÃO APERTOU: o amarelo (1,5 s), o verde (10 s) e folga. */
const PRAZO_NAO_APERTOU_MS = 20_000;

const botao = (page: Page) => page.locator("button.botao-rodada");
const tituloDoDisplay = (page: Page) => page.locator(".mensagem-titulo");
const confrontoDoCard = (page: Page) => page.locator(".card-rodada-confronto");
const painelDoCard = (page: Page) => page.locator(".card-rodada .mensagem-titulo");

test.afterEach(() => {
  fecharRobos();
});

/** Espera o botão da rodada no estado (`botao-rodada-<estado>`). */
async function esperarEstado(page: Page, estado: string, prazoMs = 10_000): Promise<void> {
  await expect(botao(page)).toHaveClass(new RegExp(`(^|\\s)botao-rodada-${estado}(\\s|$)`), {
    timeout: prazoMs,
  });
}

/**
 * Espera o amarelo dentro da página: ele dura só 1,5 s, e um `expect` de fora pode perdê-lo.
 * Chame **antes** do `mesa.jogar()` e espere a promessa depois.
 */
function vigiarAmarelo(page: Page): Promise<unknown> {
  return page.waitForFunction(() => document.querySelector("button.botao-rodada-amarelo") !== null);
}

/** O tempo que o celular mandou nesta rodada, lido da mesa. */
async function tempoDe(mesa: Mesa, nome: string): Promise<number> {
  const id = mesa.idDe(nome);
  const retrato = await mesa.esperar((r) => r.rodada?.respostas[id]?.tipo === "tempo");
  const resposta = retrato.rodada?.respostas[id];
  if (resposta?.tipo !== "tempo") throw new Error(`Sem o tempo de ${nome}`);
  return resposta.ms;
}

/**
 * Um jogo novo com o celular aceito na sala, sem escalação. `antesDoGoto` roda depois da sonda e
 * antes do `page.goto` (o `controlarRede` tem de vir antes dele).
 */
async function celularNaSala(
  page: Page,
  {
    nome = EU,
    pausaRevelacaoMs,
    antesDoGoto,
  }: {
    nome?: string;
    pausaRevelacaoMs?: number;
    antesDoGoto?: () => Promise<void>;
  } = {},
): Promise<{ codigo: string; mesa: Mesa }> {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await prepararSonda(page, pausaRevelacaoMs === undefined ? {} : { pausaRevelacaoMs });
  await antesDoGoto?.();
  await entrarNoJogo(page, codigo, nome);
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
  await mesa.aceitar(nome);
  await esperarEstado(page, "aguarde");
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  return { codigo, mesa };
}

/** Robôs aceitos na sala, na ordem dos nomes. */
async function robosNaSala(codigo: string, mesa: Mesa, nomes: string[]): Promise<Robo[]> {
  const robos: Robo[] = [];
  for (const nome of nomes) {
    const robo = await criarRobo(codigo, nome);
    await robo.pedir();
    await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
    await mesa.aceitar(nome);
    robos.push(robo);
  }
  return robos;
}

/** A referência: o retângulo do botão na sala sem escalação, já conferido na primeira tela. */
async function referenciaDaSala(page: Page): Promise<Retangulo> {
  const { top, left, width, height } = await medirBotao(page);
  const referencia = { top, left, width, height };
  await conferirBotao(page, "sala sem escalação", referencia);
  return referencia;
}

for (const tamanho of TAMANHOS) {
  test.describe(`${tamanho.width}x${tamanho.height}`, () => {
    test.use({ viewport: tamanho, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

    // os três tamanhos no Chromium; no WebKit só 390x664 (spec R1 §8)
    test.beforeEach(({ browserName }, testInfo) => {
      test.skip(
        testInfo.project.name === "celular-iphone" && tamanho.width !== 390,
        "no WebKit só 390x664",
      );
      test.slow(browserName === "webkit", "o WebKit e o relógio da rodada");
    });

    test("sala, escalado, rodada e ganhou", async ({ page }) => {
      const { codigo, mesa } = await celularNaSala(page, { pausaRevelacaoMs: PAUSA_REVELACAO_MS });
      const referencia = await referenciaDaSala(page);
      const [bia] = await robosNaSala(codigo, mesa, ["Bia", "Caio"]);
      if (bia === undefined) throw new Error("Sem a Bia");

      await mesa.escalar(["Bia", "Caio"]);
      await expect(confrontoDoCard(page)).toHaveText("Bia × Caio vão disputar");
      await conferirBotao(page, "sala com escalação", referencia);

      await mesa.escalar([EU, "Bia"]);
      await esperarEstado(page, "espera");
      await conferirBotao(page, "escalado", referencia);

      const amarelo = vigiarAmarelo(page);
      await mesa.jogar();
      await amarelo;
      await conferirBotao(page, "amarelo", referencia);

      await esperarVerde(page);
      await conferirBotao(page, "verde", referencia);

      await tocarBotao(page);
      await esperarEstado(page, "apertou");
      await conferirBotao(page, "apertou", referencia);

      // a Bia responde depois do toque, com um tempo maior: a Ana ganha
      const ms = await tempoDe(mesa, EU);
      await bia.responder({ tipo: "tempo", ms: ms + 50 });
      await expect(tituloDoDisplay(page)).toHaveText("E O VENCEDOR É…");
      await conferirBotao(page, "revelação", referencia);

      await esperarEstado(page, "venceu");
      await conferirBotao(page, "ganhou", referencia);

      // a mesa escala durante o resultado (outra ordem: a escalação mudou)
      await mesa.escalar(["Bia", EU]);
      await esperarEstado(page, "espera");
      await conferirBotao(page, "escalado para a próxima", referencia);
      mesa.fechar();
    });

    test("perdeu, queimou e ninguém", async ({ page }) => {
      const { codigo, mesa } = await celularNaSala(page);
      const referencia = await referenciaDaSala(page);
      const [bia] = await robosNaSala(codigo, mesa, ["Bia"]);
      if (bia === undefined) throw new Error("Sem a Bia");
      await mesa.escalar([EU, "Bia"]);
      await esperarEstado(page, "espera");

      // perdeu: a Bia manda 1 ms; a Ana toca no verde, depois
      await mesa.jogar();
      await bia.responder({ tipo: "tempo", ms: 1 });
      await esperarVerde(page);
      await tocarBotao(page);
      await expect(painelDoCard(page)).toHaveText("BIA VENCEU!");
      await esperarEstado(page, "perdeu");
      await conferirBotao(page, "perdeu", referencia);

      // queimou: o toque no amarelo
      const queimar = noBotao(page, "ESPERA", { tocar: true });
      await mesa.jogar();
      await queimar;
      await bia.responder({ tipo: "tempo", ms: 1 });
      await expect(painelDoCard(page)).toHaveText("BIA VENCEU!");
      await esperarEstado(page, "queimou");
      await conferirBotao(page, "queimou", referencia);

      // ninguém: a Ana e a Bia queimam
      const queimarDeNovo = noBotao(page, "ESPERA", { tocar: true });
      await mesa.jogar();
      await queimarDeNovo;
      await bia.responder({ tipo: "queimou" });
      await mesa.esperar((r) => r.rodada?.resultado?.tipo === "ninguem");
      await expect(painelDoCard(page)).toHaveText("NINGUÉM VENCEU");
      await esperarEstado(page, "queimou");
      await conferirBotao(page, "ninguém", referencia);
      mesa.fechar();
    });

    test("não apertou e parada", async ({ page }) => {
      test.slow();
      const { codigo, mesa } = await celularNaSala(page);
      const referencia = await referenciaDaSala(page);
      const [bia] = await robosNaSala(codigo, mesa, ["Bia"]);
      if (bia === undefined) throw new Error("Sem a Bia");
      await mesa.escalar([EU, "Bia"]);
      await esperarEstado(page, "espera");

      // não apertou: sem toque até o fim do verde
      await mesa.jogar();
      await bia.responder({ tipo: "tempo", ms: 1 });
      await esperarVerde(page);
      await esperarEstado(page, "naoApertou", PRAZO_NAO_APERTOU_MS);
      await conferirBotao(page, "não apertou", referencia);

      // parada: a mesa PARA no verde; o botão mostra o que eu fiz, como na main (J-09)
      await mesa.jogar();
      await esperarVerde(page);
      await mesa.parar();
      await expect(painelDoCard(page)).toHaveText("RODADA PARADA");
      await esperarEstado(page, "naoApertou");
      await conferirBotao(page, "parada", referencia);
      mesa.fechar();
    });

    test("empate pendente e dividido", async ({ page }) => {
      const { codigo, mesa } = await celularNaSala(page);
      const referencia = await referenciaDaSala(page);
      const pedro = await jogadorRobo(codigo, "Pedro");
      pedro.pedir();
      await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Pedro"));
      await mesa.aceitar("Pedro");
      await mesa.escalar([EU, "Pedro"]);
      await esperarEstado(page, "espera");

      await mesa.jogar();
      const rodadaId = mesa.retrato().rodada?.id ?? "";
      await esperarVerde(page);
      await tocarBotao(page);
      // o Pedro manda o mesmo tempo que o celular mandou
      const ms = await tempoDe(mesa, EU);
      pedro.responder(rodadaId, { tipo: "tempo", ms });
      await mesa.esperar((r) => r.empate !== null);
      await expect(painelDoCard(page)).toHaveText("EMPATE!");
      await esperarEstado(page, "apertou");
      await conferirBotao(page, "empate pendente", referencia);

      // OS DOIS GANHAM
      await mesa.dividir();
      await esperarEstado(page, "venceu");
      await conferirBotao(page, "empate dividido", referencia);
      pedro.fechar();
      mesa.fechar();
    });

    test("fora desta rodada, assistindo e reconectando", async ({ page }) => {
      let rede: Rede | null = null;
      const { codigo, mesa } = await celularNaSala(page, {
        antesDoGoto: async () => {
          // antes do `page.goto`: o `routeWebSocket` só pega as conexões abertas depois dele
          rede = await controlarRede(page, "ambos");
        },
      });
      const referencia = await referenciaDaSala(page);
      const robos = await robosNaSala(codigo, mesa, ["Bia", "Caio"]);
      await mesa.escalar([EU, "Bia"]);
      await esperarEstado(page, "espera");

      // fora desta: recarrega no meio da rodada
      const amarelo = vigiarAmarelo(page);
      await mesa.jogar();
      await amarelo;
      await page.reload();
      await expect(tituloDoDisplay(page)).toHaveText("Você ficou fora desta rodada");
      await esperarEstado(page, "naoApertou");
      await conferirBotao(page, "fora desta rodada", referencia);
      await mesa.parar();

      // assistindo: uma rodada sem o celular
      await mesa.escalar(["Bia", "Caio"]);
      await esperarEstado(page, "aguarde");
      await mesa.jogar();
      // quem assiste segue no AGUARDE: o título é que diz que a rodada começou
      await expect(page.locator(".card-rodada-titulo")).toHaveText(/^RODADA \d+$/);
      await esperarEstado(page, "aguarde");
      await conferirBotao(page, "assistindo", referencia);

      // escalado durante a rodada que ele assiste: a linha "Você foi escalado para a próxima" no
      // resultado (D-67)
      await mesa.escalar(["Bia", "Caio", EU]);
      for (const robo of robos) await robo.responder({ tipo: "tempo", ms: 1 });
      await mesa.esperar((r) => r.rodada?.estado === "fechada");
      await expect(page.getByText("Você foi escalado para a próxima").first()).toBeVisible();
      await conferirBotao(page, "escalado para a próxima, no resultado", referencia);

      // reconectando: a rede cai na sala
      await mesa.escalar(["Bia", "Caio"]);
      await esperarEstado(page, "aguarde");
      const minhaRede = rede as Rede | null;
      if (minhaRede === null) throw new Error("Sem a rede controlada");
      await minhaRede.cair();
      // na página do jogo, a conexão mora na luz do card do jogo, e não no aviso "Reconectando…"
      await expect(page.getByText("RECONECTANDO", { exact: true })).toBeVisible();
      await conferirBotao(page, "reconectando", referencia);
      await minhaRede.voltar();
      await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
      await conferirBotao(page, "de volta online", referencia);
      mesa.fechar();
    });

    test("com a página rolada, o foco não deixa o botão embaixo da barra", async ({ page }) => {
      const { codigo, mesa } = await celularNaSala(page);
      await robosNaSala(codigo, mesa, ["Bia", "Caio", "Duda", "Enzo"]);
      // a lista ainda pode estar chegando: sem as linhas, a página não tem altura para rolar
      await expect(page.getByTitle("Enzo", { exact: true })).toBeVisible();
      // o topo do botão fica a 10 px do alto da janela, por baixo da barra de 56 px
      await page.evaluate(() => {
        const alvo = document.querySelector("button.botao-rodada");
        window.scrollBy(0, (alvo?.getBoundingClientRect().top ?? 0) - 10);
      });
      expect((await medirBotao(page)).top).toBeLessThan(56);

      // ser escalado leva o foco ao botão
      await mesa.escalar([EU, "Bia"]);
      await expect(botao(page)).toBeFocused();
      await expect.poll(async () => (await medirBotao(page)).top).toBeGreaterThanOrEqual(56);
      mesa.fechar();
    });

    test("letra a 200%: o botão não muda de lugar entre os estados", async ({ page }) => {
      const { codigo, mesa } = await celularNaSala(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      // só o retângulo igual: com a letra dobrada, a primeira tela não é critério
      const { top, left, width, height } = await medirBotao(page);
      const referencia = { top, left, width, height };
      const [bia] = await robosNaSala(codigo, mesa, ["Bia"]);
      if (bia === undefined) throw new Error("Sem a Bia");

      await mesa.escalar([EU, "Bia"]);
      await esperarEstado(page, "espera");
      await conferirRetangulo(page, "escalado", referencia);

      await mesa.jogar();
      await esperarVerde(page);
      await conferirRetangulo(page, "verde", referencia);

      await tocarBotao(page);
      await bia.responder({ tipo: "tempo", ms: 1 });
      await esperarEstado(page, "perdeu");
      await conferirRetangulo(page, "resultado", referencia);
      mesa.fechar();
    });

    test("nomes longos: jogo de 40 letras e jogador de 20", async ({ page }) => {
      const nomeJogo = "Festa de fim de ano da família Albuquerq";
      const meuNome = "Maximiliano Ferreira";
      expect(nomeJogo).toHaveLength(40);
      expect(meuNome).toHaveLength(20);
      const { codigo, mesa } = await celularNaSala(page, { nome: meuNome });
      await mesa.renomearJogo(nomeJogo);
      await expect(page.getByText(nomeJogo).first()).toBeVisible();
      const referencia = await referenciaDaSala(page);
      const nomes = Array.from({ length: 9 }, (_, i) => `Jogadora Comprida 0${i + 1}`);
      await robosNaSala(codigo, mesa, nomes);

      await mesa.escalar(nomes);
      await expect(confrontoDoCard(page)).toContainText("vão disputar");
      await conferirBotao(page, "sala com 9 escalados", referencia);

      await mesa.escalar([meuNome, ...nomes]);
      await esperarEstado(page, "espera");
      await conferirBotao(page, "escalado com 9", referencia);
      mesa.fechar();
    });
  });
}

// 375x548 (iPhone SE com as barras do Safari): só informação, sem `expect` da posição (DJ-16)
test.describe("375x548", () => {
  test.use({
    viewport: { width: 375, height: 548 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });

  test("estados da rodada, medidos sem falhar", async ({ page, browserName }, testInfo) => {
    test.slow(browserName === "webkit", "o WebKit e o relógio da rodada");
    const { codigo, mesa } = await celularNaSala(page, { pausaRevelacaoMs: PAUSA_REVELACAO_MS });
    const medidas: string[] = [];
    let referencia: Retangulo | null = null;
    async function medir(estado: string) {
      const m = await medirBotao(page);
      referencia ??= m;
      const mudou = (["top", "left", "width", "height"] as const).some(
        (lado) => Math.abs(m[lado] - (referencia as Retangulo)[lado]) > 1,
      );
      const inteiro = m.top >= 0 && m.top + m.height <= m.innerHeight;
      medidas.push(
        `${estado}: top ${m.top.toFixed(1)}, pé ${(m.top + m.height).toFixed(1)} de ` +
          `${m.innerHeight}, scrollY ${m.scrollY}${inteiro ? "" : ", CORTADO"}${mudou ? ", MUDOU" : ""}`,
      );
    }
    await medir("sala sem escalação");
    const [bia] = await robosNaSala(codigo, mesa, ["Bia", "Caio"]);
    if (bia === undefined) throw new Error("Sem a Bia");

    await mesa.escalar(["Bia", "Caio"]);
    await expect(confrontoDoCard(page)).toHaveText("Bia × Caio vão disputar");
    await medir("sala com escalação");
    await mesa.escalar([EU, "Bia"]);
    await esperarEstado(page, "espera");
    await medir("escalado");
    const amarelo = vigiarAmarelo(page);
    await mesa.jogar();
    await amarelo;
    await medir("amarelo");
    await esperarVerde(page);
    await medir("verde");
    await tocarBotao(page);
    await esperarEstado(page, "apertou");
    await medir("apertou");
    const ms = await tempoDe(mesa, EU);
    await bia.responder({ tipo: "tempo", ms: ms + 50 });
    await expect(tituloDoDisplay(page)).toHaveText("E O VENCEDOR É…");
    await medir("revelação");
    await esperarEstado(page, "venceu");
    await medir("ganhou");
    await mesa.escalar(["Bia", EU]);
    await esperarEstado(page, "espera");
    await medir("escalado para a próxima");

    const description = medidas.join("; ");
    testInfo.annotations.push({ type: "375x548", description });
    console.log(`[375x548 ${testInfo.project.name}] ${description}`);
    mesa.fechar();
  });
});
