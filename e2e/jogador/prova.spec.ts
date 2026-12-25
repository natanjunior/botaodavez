/**
 * Provas do ambiente: qual jeito de derrubar a rede fecha o WebSocket já aberto, e se o Wake Lock
 * de verdade responde no navegador de cada projeto. Os resultados decidem `MODO_REDE` e
 * `WAKE_LOCK_REAL`. A prova do `setOffline` saiu: nos dois celulares a mesa não via o jogador
 * `offline` em 2000 ms (o socket aberto não cai com a rede do contexto), e o `routeWebSocket`
 * passou nos dois.
 */
import { expect, type Page } from "@playwright/test";
import {
  entrarNoJogo,
  jogadorNaSala,
  paginaDoAparelho,
  prepararSonda,
  test,
} from "../comum/apoio-jogo.ts";
import { abrirMesa, criarJogoE2e, type Mesa } from "../comum/mesa.ts";
import { observar } from "../comum/observador.ts";
import { controlarRede, type ModoRede } from "../comum/rede.ts";

/** Menos que a batida (2500 ms): quem derruba é a rede, não o vigia de zumbi. */
const PRAZO_QUEDA_MS = 2000;

async function presencaDe(
  mesa: Mesa,
  nome: string,
  presenca: "online" | "offline",
  prazoMs: number,
) {
  await mesa.esperar(
    (r) => r.jogadores.some((j) => j.nome === nome && j.presenca === presenca),
    prazoMs,
  );
}

async function provarQueda(page: Page, mesa: Mesa, codigo: string, modo: ModoRede) {
  const rede = await controlarRede(page, modo);
  await prepararSonda(page);
  await entrarNoJogo(page, codigo, "Ana");
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Ana"));
  await mesa.aceitar("Ana");
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();

  await rede.cair();
  await presencaDe(mesa, "Ana", "offline", PRAZO_QUEDA_MS);
  // segura: as tentativas de reconectar com a rede caída não passam. Fica (D-93): simula o tempo
  // do usuário, a rede fora do ar por um tempo, e não espera estado nenhum
  await page.waitForTimeout(3000);
  const ana = mesa.retrato().jogadores.find((j) => j.nome === "Ana");
  expect(ana?.presenca).toBe("offline");
  await rede.voltar();
  await presencaDe(mesa, "Ana", "online", 15_000);
}

test("prova · routeWebSocket derruba e segura a conexão", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await paginaDoAparelho(browser);
  await provarQueda(page, mesa, codigo, "routeWebSocket");
  mesa.fechar();
});

test("prova · Wake Lock no navegador do projeto", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const page = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const resultado = await page.evaluate(async () => {
    if (!("wakeLock" in navigator)) return "sem";
    try {
      const trava = await navigator.wakeLock.request("screen");
      await trava.release();
      return "ok";
    } catch {
      return "recusado";
    }
  });
  test.info().annotations.push({
    type: "wakeLock",
    description: `${test.info().project.name}: ${resultado}`,
  });
  console.log(`wakeLock ${test.info().project.name}: ${resultado}`);
  mesa.fechar();
});

test("o observador não aparece na lista de jogadores e vê o retrato novo", async ({ browser }) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  await jogadorNaSala(browser, mesa, codigo, "Ana");
  const observador = await observar(codigo);
  const marca = observador.marca();

  await mesa.renomearJogo("Natal 2026");

  const visto = await observador.esperar((r) => r.nomeJogo === "Natal 2026");
  expect(observador.retratosDesde(marca)).toContainEqual(visto);
  expect(observador.retrato().nomeJogo).toBe("Natal 2026");
  expect(observador.retrato().jogadores.map((j) => j.nome)).toEqual(["Ana"]);
  observador.fechar();
  mesa.fechar();
});
