/** Acessibilidade da rodada nos dois esquemas (CEN-59) e a trava de tela do escalado (CEN-60). */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import AxeBuilder from "@axe-core/playwright";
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
} from "./apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, jogadorRobo, type Mesa } from "./mesa.ts";

test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "WebKit, axe e o relógio da rodada");
});

/** O corpo do aparelho em cada esquema (D-36): bege no claro, chumbo no escuro. */
const FUNDO = { light: "rgb(191, 170, 136)", dark: "rgb(44, 46, 50)" } as const;

const titulo = (page: Page) => page.locator(".mensagem-titulo");

type Esquema = "light" | "dark";

/** Troca o esquema do sistema e espera o corpo do aparelho mudar de cor. */
async function esquema(page: Page, colorScheme: Esquema): Promise<void> {
  await page.emulateMedia({ colorScheme });
  await expect(page.locator("body")).toHaveCSS("background-color", FUNDO[colorScheme]);
}

/** Erros do axe (WCAG 2 A e AA) na página inteira, no esquema em vigor. */
async function errosDoAxe(page: Page, momento: string): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  return violations.map((v) => `${momento}: ${v.id} em ${v.nodes.map((n) => n.target).join(", ")}`);
}

/** O axe-core que o `@axe-core/playwright` usa (o pnpm não o expõe na raiz). */
const FONTE_DO_AXE = readFileSync(
  createRequire(createRequire(import.meta.url).resolve("@axe-core/playwright")).resolve("axe-core"),
  "utf8",
);

type AxeNaPagina = {
  run(
    contexto: Element,
    opcoes: { runOnly: { type: "tag"; values: string[] } },
  ): Promise<{ violations: { id: string; nodes: { target: unknown[] }[] }[] }>;
};

/**
 * Espera o amarelo e analisa o bloco da rodada no mesmo instante, dentro da página: o amarelo do
 * e2e dura 1,5 s, e o `AxeBuilder` (que injeta o axe a cada análise e conversa com o teste a cada
 * passo) não cabe nele no WebKit. O axe já está na página (`addScriptTag`); a análise só vale se
 * o botão ainda mostrar ESPERA no fim dela.
 */
async function errosNoAmarelo(page: Page, momento: string): Promise<string[]> {
  const { erros, aindaEspera } = await page.evaluate(
    async ({ tags }) => {
      const axe = (window as unknown as { axe: AxeNaPagina }).axe;
      const texto = () =>
        document.querySelector("button.botao-rodada .botao-rodada-texto")?.textContent ?? null;
      const inicio = performance.now();
      while (texto() !== "ESPERA") {
        if (performance.now() - inicio > 10_000) throw new Error("O amarelo não apareceu");
        await new Promise(requestAnimationFrame);
      }
      const bloco = document.querySelector("button.botao-rodada")?.closest("section");
      if (bloco == null) throw new Error("Sem o bloco da rodada");
      const { violations } = await axe.run(bloco, { runOnly: { type: "tag", values: tags } });
      return {
        erros: violations.map((v) => `${v.id} em ${v.nodes.map((n) => n.target).join(", ")}`),
        aindaEspera: texto() === "ESPERA",
      };
    },
    { tags: ["wcag2a", "wcag2aa"] },
  );
  expect(aindaEspera, `a análise do ESPERA (${momento}) passou do amarelo`).toBe(true);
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

test("CEN-59 · rodada em claro e em escuro sem erro do axe", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  await ana.addScriptTag({ content: FONTE_DO_AXE });
  const pedro = await roboNaSala(mesa, codigo, "Pedro");
  await mesa.escalar(["Ana", "Pedro"]);
  await expect(titulo(ana)).toHaveText("VOCÊ FOI ESCALADO!");
  const erros: string[] = [];

  // uma rodada em cada esquema; o Pedro (sem navegador) queima, a Ana toca no verde e vence
  for (const colorScheme of ["light", "dark"] as const) {
    await esquema(ana, colorScheme);
    erros.push(...(await errosDoAxe(ana, `${colorScheme} antes do jogar`)));

    // ESPERA: a análise do bloco da rodada corre dentro do amarelo (a página em volta é a das
    // análises de antes e de depois)
    const amarelo = errosNoAmarelo(ana, `${colorScheme} espera`);
    await mesa.jogar();
    pedro.responder(mesa.retrato().rodada?.id ?? "", { tipo: "queimou" });
    erros.push(...(await amarelo));

    await noBotao(ana, "JÁ!", { tocar: true });
    await expect(titulo(ana)).toHaveText("ANA VENCEU!");
    await expect(ana.getByRole("list", { name: "ORDEM DE CHEGADA" })).toBeVisible();
    erros.push(...(await errosDoAxe(ana, `${colorScheme} resultado`)));
  }

  expect(erros).toEqual([]);
  pedro.fechar();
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
  zeca.responder(mesa.retrato().rodada?.id ?? "", { tipo: "tempo", ms: 9000 });
  await tocarBotao(ana);
  await mesa.esperar((r) => r.rodada?.resultado !== null && r.rodada?.resultado !== undefined);

  // a mesa escala outros: a Ana volta para a sala e a trava solta
  await mesa.escalar(["Zeca", "Bia"]);
  await expect(ana.getByRole("heading", { name: "SALA", exact: true })).toBeVisible();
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
