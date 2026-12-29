/**
 * Acessibilidade do celular em cada tela e estado (CEN-58, 59; spec E6 §6.7), nos dois esquemas e
 * no alto contraste do Windows (`forcedColors`, só no Chromium), e a trava de tela do escalado
 * (CEN-60). Violação de qualquer impacto entra na lista (D-88).
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, type Page } from "@playwright/test";
import {
  entrarNoJogo,
  jogadorNaSala,
  lerSonda,
  noBotao,
  paginaDoAparelho,
  prepararSonda,
  test,
  tocarBotao,
  WAKE_LOCK_REAL,
} from "../comum/apoio-jogo.ts";
import { type Esquema, errosDoAxe, esquema, TAGS_DO_AXE } from "../comum/axe.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "../comum/mesa.ts";
import { abrirMenu, esperarVerde, linhaDoCard, noMenu, tecla, titulo } from "../comum/seletores.ts";

test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "WebKit, axe e o relógio da rodada");
});

/** O axe-core que o `@axe-core/playwright` usa (o pnpm não o expõe na raiz). */
const FONTE_DO_AXE = readFileSync(
  createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright")).resolve("axe-core"),
  "utf8",
);

type AxeNaPagina = {
  run(
    contexto: Element,
    opcoes: {
      runOnly: { type: "tag"; values: string[] };
      rules: Record<string, { enabled: boolean }>;
    },
  ): Promise<{ violations: { id: string; nodes: { target: unknown[] }[] }[] }>;
};

/**
 * Espera o botão da rodada mostrar `texto` e analisa no mesmo instante, dentro da página: o
 * amarelo do e2e dura 1,5 s e o verde 10 s, e o `AxeBuilder` (que injeta o axe a cada análise e
 * conversa com o teste a cada passo) não cabe no amarelo no WebKit nem, com a suíte inteira
 * rodando, nas quatro análises do verde. O axe já está na página (`addScriptTag`); no ESPERA
 * analisa o bloco da rodada (a página em volta é a do verde), no JÁ! a página inteira. A análise
 * só vale se o botão ainda mostrar `texto` no fim dela.
 */
async function errosNoBotao(
  page: Page,
  texto: "ESPERA" | "JÁ!",
  momento: string,
  { semContraste }: { semContraste: boolean },
): Promise<string[]> {
  const { erros, aindaNele } = await page.evaluate(
    async ({ tags, semContraste, esperado }) => {
      const axe = (window as unknown as { axe: AxeNaPagina }).axe;
      const agora = () =>
        document.querySelector("button.botao-rodada .botao-rodada-texto")?.textContent ?? null;
      const inicio = performance.now();
      while (agora() !== esperado) {
        if (performance.now() - inicio > 15_000) throw new Error(`${esperado} não apareceu`);
        await new Promise(requestAnimationFrame);
      }
      const alvo =
        esperado === "ESPERA"
          ? document.querySelector("button.botao-rodada")?.closest("section")
          : document.documentElement;
      if (alvo == null) throw new Error("Sem o bloco da rodada");
      // no alto contraste o contraste é do sistema (o `analisar` do `comum/axe.ts` explica)
      const rules = semContraste ? { "color-contrast": { enabled: false } } : {};
      const { violations } = await axe.run(alvo, {
        runOnly: { type: "tag", values: tags },
        rules,
      });
      return {
        erros: violations.map((v) => `${v.id} em ${v.nodes.map((n) => n.target).join(", ")}`),
        aindaNele: agora() === esperado,
      };
    },
    { tags: TAGS_DO_AXE, semContraste, esperado: texto },
  );
  expect(aindaNele, `a análise do ${texto} (${momento}) passou do estado`).toBe(true);
  return erros.map((e) => `${momento}: ${e}`);
}

/** Um jogador sem navegador, aceito pela mesa. */
async function roboNaSala(mesa: Mesa, codigo: string, nome: string) {
  const robo = await jogadorRobo(codigo, nome);
  robo.pedir();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === nome));
  await mesa.aceitar(nome);
  return robo;
}

const axe = (page: Page, tela: string) => errosDoAxe(page, tela, { contrasteForcado: true });

/** O texto à vista de um aviso; a região viva ao lado o repete. */
const aviso = (page: Page, texto: string) => page.locator(".aviso-texto", { hasText: texto });

/** Ana num celular e o Pedro robô, os dois na sala e escalados. */
async function anaEPedroEscalados(browser: Parameters<typeof jogadorNaSala>[0]) {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const pedro = await roboNaSala(mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  return { mesa, ana, pedro };
}

const idDaRodada = (mesa: Mesa) => mesa.retrato().rodada?.id ?? "";

test("CEN-58, 59 · entrar vazio, com erro, com nome guardado e sem internet", async ({ page }) => {
  test.slow();
  const erros: string[] = [];
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "CÓDIGO DO JOGO", exact: true })).toBeVisible();
  erros.push(...(await axe(page, "entrar vazio")));

  await page.getByRole("textbox", { name: "Código do jogo" }).fill("ZZZZZ");
  await tecla(page, "ENTRAR").click();
  await expect(page.getByText("Não achamos esse jogo. Confere o código?")).toBeVisible();
  erros.push(...(await axe(page, "entrar com erro")));

  // o perfil guardado num jogo aparece no jogo seguinte
  await entrarNoJogo(page, await criarJogoE2e(), "Vó Maria");
  await page.goto(`/${await criarJogoE2e()}`);
  await expect(page.getByRole("textbox", { name: "NOME" })).toHaveValue("Vó Maria");
  erros.push(...(await axe(page, "entrar com nome guardado")));

  await page.context().setOffline(true);
  await expect(aviso(page, "Sem internet")).toBeVisible();
  erros.push(...(await axe(page, "entrar sem internet")));
  await page.context().setOffline(false);

  expect(erros).toEqual([]);
});

test("CEN-58, 59 · aguardando, recusado, sala, escalado e espectador", async ({ browser }) => {
  test.slow();
  const erros: string[] = [];
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await paginaDoAparelho(browser);
  await prepararSonda(ana);
  await entrarNoJogo(ana, codigo, "Ana");
  erros.push(...(await axe(ana, "aguardando")));

  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.recusar("Ana");
  await expect(aviso(ana, "O organizador não aceitou sua entrada")).toBeVisible();
  erros.push(...(await axe(ana, "recusado")));

  await tecla(ana, "ENTRAR").click();
  await expect(ana.getByText("Aguardando o organizador aceitar…", { exact: true })).toBeVisible();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.aceitar("Ana");
  await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
  erros.push(...(await axe(ana, "sala")));

  const pedro = await roboNaSala(mesa, codigo, "Pedro");
  const bia = await roboNaSala(mesa, codigo, "Bia");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  erros.push(...(await axe(ana, "escalado")));

  // espectador: a rodada é do Pedro e da Bia, que caem logo depois do JOGAR (a trava do servidor
  // só corta quem está online: a rodada fica em andamento)
  await mesa.escalar(["Pedro", "Bia"]);
  await expect(titulo(ana)).toHaveText("Pedro × Bia vão disputar");
  await mesa.jogar();
  pedro.fechar();
  bia.fechar();
  await expect(ana.getByRole("heading", { name: "RODADA 1", exact: true })).toBeVisible();
  await expect(
    ana.getByRole("list", { name: "Pedro × Bia", exact: true }).getByRole("listitem"),
  ).toHaveCount(2);
  await expect(tecla(ana, "ASSISTINDO")).toHaveAttribute("aria-disabled", "true");
  erros.push(...(await axe(ana, "espectador")));
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");

  expect(erros).toEqual([]);
  mesa.fechar();
});

test("CEN-58, 59 · amarelo, verde e queimou", async ({ browser, browserName }) => {
  test.slow();
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);
  await ana.addScriptTag({ content: FONTE_DO_AXE });
  const erros: string[] = [];

  // ESPERA e JÁ!: uma rodada por modo, com a análise do bloco da rodada dentro do amarelo e a da
  // página inteira dentro do verde. O Pedro queima; a Ana toca no verde depois da análise e vence
  const modos: { colorScheme: Esquema; forcado: boolean }[] = [
    { colorScheme: "light", forcado: false },
    { colorScheme: "dark", forcado: false },
  ];
  if (browserName === "chromium") {
    modos.push({ colorScheme: "light", forcado: true }, { colorScheme: "dark", forcado: true });
  }
  for (const { colorScheme, forcado } of modos) {
    // o `esquema` confere o fundo do aparelho, que o alto contraste troca: ele vem depois
    await ana.emulateMedia({ forcedColors: null });
    await esquema(ana, colorScheme);
    if (forcado) await ana.emulateMedia({ forcedColors: "active" });
    const rotulo = `espera ${colorScheme}${forcado ? " alto contraste" : ""}`;
    const amarelo = errosNoBotao(ana, "ESPERA", rotulo, { semContraste: forcado });
    await mesa.jogar();
    pedro.responder(idDaRodada(mesa), { tipo: "queimou" });
    erros.push(...(await amarelo));
    const verde = rotulo.replace("espera", "verde");
    erros.push(...(await errosNoBotao(ana, "JÁ!", verde, { semContraste: forcado })));
    await tocarBotao(ana);
    await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  }
  await ana.emulateMedia({ forcedColors: null });

  // QUEIMOU!: a rodada espera o Pedro, que só responde depois das análises
  const queimar = noBotao(ana, "ESPERA", { tocar: true });
  await mesa.jogar();
  await queimar;
  await expect(tecla(ana, "QUEIMOU!")).toBeVisible();
  erros.push(...(await axe(ana, "queimou")));
  expect(mesa.retrato().rodada?.estado).toBe("emAndamento");
  pedro.responder(idDaRodada(mesa), { tipo: "tempo", ms: 500 });
  await expect(linhaDoCard(ana)).toHaveText("PEDRO VENCEU! 0,500");

  expect(erros).toEqual([]);
  pedro.fechar();
  mesa.fechar();
});

test("CEN-58, 59 · resultado com vencedor, empate pendente e ninguém, e FIM", async ({
  browser,
}) => {
  test.slow();
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);
  const erros: string[] = [];

  // vencedor: o Pedro queima e a Ana toca no verde
  await mesa.jogar();
  pedro.responder(idDaRodada(mesa), { tipo: "queimou" });
  await noBotao(ana, "JÁ!", { tocar: true, prazoMs: 15_000 });
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  await expect(ana.getByRole("list", { name: "ORDEM DE CHEGADA" })).toBeVisible();
  erros.push(...(await axe(ana, "resultado com vencedor")));

  // empate pendente: o Pedro responde o mesmo tempo da Ana
  await mesa.jogar();
  const rodadaId = idDaRodada(mesa);
  await esperarVerde(ana);
  await tocarBotao(ana);
  const idAna = mesa.idDe("Ana");
  const comAna = await mesa.esperar((r) => r.rodada?.respostas[idAna]?.tipo === "tempo");
  const resposta = comAna.rodada?.respostas[idAna];
  pedro.responder(rodadaId, { tipo: "tempo", ms: resposta?.tipo === "tempo" ? resposta.ms : 0 });
  await mesa.esperar((r) => r.empate !== null);
  await expect(linhaDoCard(ana)).toHaveText("EMPATE! O organizador vai decidir");
  erros.push(...(await axe(ana, "empate pendente")));

  // ninguém: os dois queimam
  await mesa.dividir();
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();
  const queimar = noBotao(ana, "ESPERA", { tocar: true });
  await mesa.jogar();
  await queimar;
  pedro.responder(idDaRodada(mesa), { tipo: "queimou" });
  await expect(linhaDoCard(ana)).toHaveText("NINGUÉM VENCEU");
  erros.push(...(await axe(ana, "ninguém venceu")));

  await mesa.encerrar();
  await expect(titulo(ana)).toHaveText("FIM DE JOGO!");
  erros.push(...(await axe(ana, "FIM")));

  expect(erros).toEqual([]);
  pedro.fechar();
  mesa.fechar();
});

test("CEN-58, 59 · painel do avatar aberto sem erro do axe em claro e escuro", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");

  const painel = await abrirMenu(ana);
  await expect(painel.getByRole("heading", { name: "Ana", exact: true })).toBeVisible();
  await expect(painel.getByRole("switch", { name: "Som" })).toBeVisible();
  await expect(noMenu(ana, "TROCAR NOME")).toBeVisible();
  await expect(noMenu(ana, "SAIR DO JOGO")).toBeVisible();
  // o painel inteiro à vista: a análise não pega a animação de entrada pela metade
  await expect(painel).toHaveAttribute("data-state", "open");
  await painel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

  expect(await errosDoAxe(ana, "painel do avatar")).toEqual([]);
  mesa.fechar();
});

test("CEN-60 · a trava de tela fica ativa durante a rodada e solta na sala", async ({
  browser,
}, testInfo) => {
  const real = WAKE_LOCK_REAL[testInfo.project.name] ?? false;
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await paginaDoAparelho(browser);
  await prepararSonda(ana);
  if (!real) {
    // onde o Wake Lock de verdade recusa (Chromium sem tela), um falso que conta os pedidos
    await ana.addInitScript(() => {
      const contagem = { pedidos: 0, soltas: 0 };
      (window as unknown as { __bdvTrava: typeof contagem }).__bdvTrava = contagem;
      const wakeLock = {
        request: async () => {
          contagem.pedidos += 1;
          const trava = new EventTarget() as EventTarget & {
            released: boolean;
            type: "screen";
            release(): Promise<void>;
          };
          trava.released = false;
          trava.type = "screen";
          trava.release = async () => {
            if (trava.released) return;
            trava.released = true;
            contagem.soltas += 1;
            trava.dispatchEvent(new Event("release"));
          };
          return trava;
        },
      };
      Object.defineProperty(navigator, "wakeLock", { configurable: true, get: () => wakeLock });
    });
  }
  await entrarNoJogo(ana, codigo, "Ana");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.aceitar("Ana");
  await expect(ana.getByText("ONLINE", { exact: true })).toBeVisible();
  const zeca = await roboNaSala(mesa, codigo, "Zeca");
  const bia = await roboNaSala(mesa, codigo, "Bia");
  const trava = async () => (await lerSonda(ana)).travaTela;

  // na sala, sem trava
  expect(await trava()).toBe("solta");

  // escalada: a trava é pedida
  await mesa.escalar(["Ana", "Zeca"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  await expect.poll(trava).toBe("ativa");

  // durante a rodada, continua ativa
  const verde = noBotao(ana, "JÁ!", { prazoMs: 15_000 });
  await mesa.jogar();
  await verde;
  expect(await trava()).toBe("ativa");
  zeca.responder(mesa.retrato().rodada?.id ?? "", { tipo: "tempo", ms: 2000 });
  await tocarBotao(ana);
  await mesa.esperar((r) => r.rodada?.resultado !== null && r.rodada?.resultado !== undefined);

  // a mesa escala outros: a Ana volta para a sala e a trava solta
  await mesa.escalar(["Zeca", "Bia"]);
  await expect(titulo(ana)).toHaveText("Zeca × Bia vão disputar");
  await expect.poll(trava).toBe("solta");
  if (!real) {
    const contagem = await ana.evaluate(
      () => (window as unknown as { __bdvTrava: { pedidos: number; soltas: number } }).__bdvTrava,
    );
    expect(contagem.pedidos).toBeGreaterThanOrEqual(1);
    expect(contagem.soltas).toBe(contagem.pedidos);
  }
  zeca.fechar();
  bia.fechar();
  mesa.fechar();
});

test("CEN-58 · sem cor, ESPERA, JÁ!, APERTOU e QUEIMOU! se distinguem por texto e símbolo", async ({
  browser,
  browserName,
}) => {
  test.slow();
  const { mesa, ana, pedro } = await anaEPedroEscalados(browser);
  // sem cor nenhuma: o alto contraste do sistema (só no Chromium) e a tela em tons de cinza
  if (browserName === "chromium") await ana.emulateMedia({ forcedColors: "active" });
  await ana.addStyleTag({ content: "html { filter: grayscale(1); }" });

  // 1. ESPERA, JÁ! e APERTOU: a Ana toca no verde; o Pedro responde depois, para fechar a rodada
  const vendoAmarelo = noBotao(ana, "ESPERA");
  await mesa.jogar();
  const amarelo = await vendoAmarelo;
  const verde = await noBotao(ana, "JÁ!");
  await tocarBotao(ana);
  const apertou = await noBotao(ana, "APERTOU");
  pedro.responder(idDaRodada(mesa), { tipo: "tempo", ms: 2000 });
  await expect(tecla(ana, "VOCÊ GANHOU!")).toBeVisible();

  // 2. QUEIMOU!: a Ana encosta no amarelo; o Pedro fecha a rodada
  const queimar = noBotao(ana, "ESPERA", { tocar: true });
  await mesa.jogar();
  await queimar;
  const queimou = await noBotao(ana, "QUEIMOU!");
  pedro.responder(idDaRodada(mesa), { tipo: "tempo", ms: 300 });
  await expect(linhaDoCard(ana)).toHaveText("PEDRO VENCEU! 0,300");

  const formas = [amarelo, verde, apertou, queimou];
  expect(formas.map((f) => f.texto)).toEqual(["ESPERA", "JÁ!", "APERTOU", "QUEIMOU!"]);
  expect(new Set(formas.map((f) => f.simbolo)).size).toBe(4);
  expect(queimou.simbolo).toBe("x");
  await ana.emulateMedia({ forcedColors: null });
  pedro.fechar();
  mesa.fechar();
});
