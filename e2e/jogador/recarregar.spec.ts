/** Recarregar no meio da rodada (T6): a página recém-aberta não segura o resultado dos outros. */
import { expect } from "@playwright/test";
import { jogadorNaSala, noBotao, test } from "../comum/apoio-jogo.ts";
import { PRAZO_RECONEXAO_MS } from "../comum/constantes.ts";
import { abrirMesa, criarJogoE2e } from "../comum/mesa.ts";
import { criarRobo } from "../comum/robo.ts";
import { minhaLinha, titulo } from "../comum/seletores.ts";

test.beforeEach(({ browserName }) => {
  test.slow(browserName === "webkit", "o relógio da rodada no WebKit");
});

test("CEN-68 · recarregar no meio da rodada: o resultado sai assim que os outros respondem", async ({
  browser,
}) => {
  const codigo = await criarJogoE2e();
  const mesa = await abrirMesa(codigo);
  const ana = await jogadorNaSala(browser, mesa, codigo, "Ana");
  const zeca = await criarRobo(codigo, "Zeca");
  await zeca.pedir();
  await mesa.esperar((r) => r.pedidos.some((p) => p.nome === "Zeca"));
  await mesa.aceitar("Zeca");
  await mesa.escalar(["Ana", "Zeca"]);

  const verde = noBotao(ana, "JÁ!", { prazoMs: 15_000 });
  await mesa.jogar();
  const idAna = mesa.idDe("Ana");
  await verde;

  // no verde, a Ana recarrega: volta fora desta rodada e manda NÃO APERTOU sozinha
  await ana.reload();
  await expect(titulo(ana)).toHaveText("Você ficou fora desta rodada");

  // o Zeca responde e o resultado sai na hora, bem antes da trava (~14,5 s da rodada)
  await zeca.responder({ tipo: "tempo", ms: 300 });
  const respondeu = Date.now();
  const fechado = await mesa.esperar(
    (r) => r.rodada?.estado === "fechada" && r.rodada.resultado !== null,
    PRAZO_RECONEXAO_MS,
  );
  expect(Date.now() - respondeu).toBeLessThan(PRAZO_RECONEXAO_MS);
  expect(fechado.rodada?.respostas[idAna]).toEqual({ tipo: "naoApertou" });

  // o celular mostra o resultado, com NÃO APERTOU na linha dela
  await expect(minhaLinha(ana)).toContainText("NÃO APERTOU");
  mesa.fechar();
});
