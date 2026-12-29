/**
 * Acessibilidade das telas da E6 que não precisam do service worker (spec E6 §6.7): a T11 offline e
 * com 4429 e o ATUALIZE O APP, nos dois esquemas e no alto contraste (só no Chromium). No celular,
 * a tela do jogador; no `desktop`, a mesa e o telão. O socket é falso (`routeWebSocket`): sem SW, um
 * `reload` offline seria a página de erro do navegador, então a T11 aparece pelo `offline` com o
 * socket fechado. Nenhum gancho de teste no app.
 */
import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import {
  ATUALIZE_O_APP,
  LIMITE_REDE,
  TITULO_SEM_CONEXAO,
} from "../packages/web/src/jogador/textos.ts";
import { paginaDoAparelho } from "./comum/apoio-jogo.ts";
import { entrarComoOrganizador, linkDoTelaoE2e, test } from "./comum/apoio-mesa.ts";
import { errosDoAxe } from "./comum/axe.ts";
import { criarJogoE2e } from "./comum/mesa.ts";
import { apoio, titulo } from "./comum/seletores.ts";

/** Um retrato de um tipo que este app não conhece: o app pede a versão nova. */
const RETRATO_NOVO_TIPO = JSON.stringify({
  tipo: "retrato",
  carga: "e2e",
  versao: 1,
  gravacao: null,
  retrato: { tipo: "novoTipo" },
});

type Superficie = { nome: string; abrir(): Promise<Page>; url: string; corpo?: "dark" };

/** As telas com jogo do projeto: o celular abre o jogo; o computador, a mesa e o telão. */
async function superficies(
  page: Page,
  browser: Parameters<typeof paginaDoAparelho>[0],
  projeto: string,
): Promise<Superficie[]> {
  const codigo = await criarJogoE2e();
  if (projeto.startsWith("celular-")) {
    return [{ nome: "celular", url: `/${codigo}`, abrir: () => paginaDoAparelho(browser) }];
  }
  await entrarComoOrganizador(page);
  const contexto = page.context();
  return [
    { nome: "mesa", url: `/mesa/${codigo}`, abrir: () => contexto.newPage() },
    // o telão é chumbo nos dois esquemas (DT-17)
    {
      nome: "telão",
      url: await linkDoTelaoE2e(codigo),
      abrir: () => contexto.newPage(),
      corpo: "dark",
    },
  ];
}

/** Uma página nova da superfície, com o socket nas mãos do teste antes do `goto`. */
async function abrirCom(s: Superficie, socket: (ws: WebSocketRoute) => void): Promise<Page> {
  const pagina = await s.abrir();
  await pagina.routeWebSocket(/\/ws\//, socket);
  await pagina.goto(s.url);
  return pagina;
}

test("T11 offline e com 4429 e ATUALIZE O APP sem erro do axe", async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const erros: string[] = [];
  for (const s of await superficies(page, browser, testInfo.project.name)) {
    // T11 offline: todo socket fecha (1001) e a rede do contexto cai
    const offline = await abrirCom(s, (ws) => void ws.close({ code: 1001 }));
    await offline.context().setOffline(true);
    await expect(titulo(offline)).toHaveText(TITULO_SEM_CONEXAO);
    const opcoes = { contrasteForcado: true, ...(s.corpo ? { corpo: s.corpo } : {}) };
    erros.push(...(await errosDoAxe(offline, `${s.nome} T11 offline`, opcoes)));
    await offline.context().setOffline(false);
    await offline.close();

    // T11 com 4429: o servidor recusa a rede, sem retrato
    const limite = await abrirCom(s, (ws) => void ws.close({ code: 4429 }));
    await expect(titulo(limite)).toHaveText(TITULO_SEM_CONEXAO);
    await expect(apoio(limite)).toContainText(LIMITE_REDE);
    erros.push(...(await errosDoAxe(limite, `${s.nome} T11 4429`, opcoes)));
    await limite.close();

    // ATUALIZE O APP: o primeiro retrato é de um tipo que o app não conhece
    const novo = await abrirCom(s, (ws) => ws.onMessage(() => ws.send(RETRATO_NOVO_TIPO)));
    await expect(titulo(novo)).toHaveText(ATUALIZE_O_APP);
    erros.push(...(await errosDoAxe(novo, `${s.nome} ATUALIZE O APP`, opcoes)));
    await novo.close();
  }
  expect(erros).toEqual([]);
});
