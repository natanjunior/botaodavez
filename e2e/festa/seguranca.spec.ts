/**
 * A jornada 5 da festa (spec E6 §6.2): a segurança pelo navegador. A Ana tem no celular a chave
 * que o app guardou e tenta, por um socket aberto à mão na página, responder pelo Pedro e mandar
 * os comandos da mesa. O servidor recusa tudo, e a rodada segue como estava até a mesa de verdade
 * mandar PARAR. O observador é um socket de organizador que só ouve.
 */
import { expect, type Page } from "@playwright/test";
import { noBotao } from "../comum/apoio-jogo.ts";
import { abrirMesaNaPagina, entrarComoOrganizador, test } from "../comum/apoio-mesa.ts";
import { criarJogoE2e } from "../comum/mesa.ts";
import { type Observador, observar } from "../comum/observador.ts";
import { linhaDoCard, tecla, titulo } from "../comum/seletores.ts";
import { celularEntra, festaLenta, mesaAceita, pessoa } from "./apoio-festa.ts";

/** Quanto o socket da Ana espera cada resposta do servidor. */
const PRAZO_DA_RESPOSTA_MS = 5000;

/** O `participacaoId` de quem tem esse nome, pelo observador. */
function idDe(observador: Observador, nome: string): string {
  const id = observador.retrato().jogadores.find((j) => j.nome === nome)?.participacaoId;
  if (id === undefined) throw new Error(`O observador não vê ${nome}`);
  return id;
}

/** Um celular entra, a mesa aceita pela tela e ele vê ONLINE. */
async function celularNaSala(
  browser: Parameters<typeof pessoa>[0],
  mesa: Page,
  codigo: string,
  nome: string,
): Promise<Page> {
  const page = await pessoa(browser, "celular");
  await celularEntra(page, codigo, nome);
  await mesaAceita(mesa, nome);
  await expect(page.getByText("ONLINE", { exact: true })).toBeVisible();
  return page;
}

type Recebidas = { tipo: string; [campo: string]: unknown }[];

/**
 * Na página da Ana: lê o token que o app guardou, abre um socket próprio para o mesmo jogo, manda o
 * `ola` de jogador com esse token, espera o retrato e manda o `responder` pelo Pedro e os três
 * comandos da mesa, um de cada vez, esperando a resposta de cada um. Devolve as respostas, sem
 * retratos nem `batida`.
 */
function tentarPelaAna(
  ana: Page,
  { codigo, rodadaId, idPedro }: { codigo: string; rodadaId: string; idPedro: string },
): Promise<Recebidas> {
  return ana.evaluate(
    ({ codigo, rodadaId, idPedro, prazoMs }) =>
      new Promise<Recebidas>((resolver, rejeitar) => {
        const token = localStorage.getItem("bdv:token");
        if (token === null) {
          rejeitar(new Error("A página da Ana não guardou token"));
          return;
        }
        const tentativas: object[] = [
          {
            tipo: "responder",
            rodadaId,
            resposta: { tipo: "tempo", ms: 150 },
            participacaoId: idPedro,
          },
          { tipo: "jogar" },
          { tipo: "parar" },
          { tipo: "tirarDoJogo", participacaoId: idPedro },
        ];
        const recebidas: Recebidas = [];
        const ws = new WebSocket(`${location.origin.replace("http", "ws")}/ws/${codigo}`);
        let limite = 0;
        const armar = () => {
          clearTimeout(limite);
          limite = window.setTimeout(() => {
            ws.close();
            rejeitar(
              new Error(`Sem resposta do servidor. Recebidas: ${JSON.stringify(recebidas)}`),
            );
          }, prazoMs);
        };
        let pronto = false;
        const proxima = () => {
          const tentativa = tentativas.shift();
          if (tentativa === undefined) {
            clearTimeout(limite);
            ws.close();
            resolver(recebidas);
            return;
          }
          armar();
          ws.send(JSON.stringify(tentativa));
        };
        ws.onopen = () => {
          armar();
          ws.send(JSON.stringify({ tipo: "ola", papel: "jogador", token }));
        };
        ws.onmessage = (evento) => {
          const mensagem = JSON.parse(String(evento.data)) as Recebidas[number];
          if (mensagem.tipo === "batida") return;
          if (!pronto) {
            if (mensagem.tipo !== "retrato") return;
            pronto = true;
            proxima();
            return;
          }
          // um retrato no meio não é resposta: o que ele mostra o observador confere
          if (mensagem.tipo === "retrato") return;
          recebidas.push(mensagem);
          proxima();
        };
        ws.onclose = (evento) => {
          if (tentativas.length > 0 || !pronto) {
            clearTimeout(limite);
            rejeitar(new Error(`O socket fechou com ${evento.code} antes do fim`));
          }
        };
      }),
    { codigo, rodadaId, idPedro, prazoMs: PRAZO_DA_RESPOSTA_MS },
  );
}

test("CEN-56 · CEN-57 · pelo navegador, um jogador não responde por outro nem comanda a mesa", async ({
  browser,
}, testInfo) => {
  festaLenta(testInfo);
  const mesa = await pessoa(browser, "mesa");
  await entrarComoOrganizador(mesa);
  const codigo = await criarJogoE2e();
  await abrirMesaNaPagina(mesa, codigo);
  const observador = await observar(codigo);
  try {
    const ana = await celularNaSala(browser, mesa, codigo, "Ana");
    const pedro = await celularNaSala(browser, mesa, codigo, "Pedro");
    const idAna = idDe(observador, "Ana");
    const idPedro = idDe(observador, "Pedro");

    // Ana e Pedro escalados e a rodada em andamento; ninguém toca
    for (const nome of ["Ana", "Pedro"]) await tecla(mesa, `ESCALAR ${nome}`).click();
    const jogar = tecla(mesa, "JOGAR");
    await expect(jogar).not.toHaveAttribute("aria-disabled", "true");
    const amarelos = [ana, pedro].map((page) => noBotao(page, "ESPERA"));
    await jogar.click();
    await expect(tecla(mesa, "PARAR")).toBeVisible();
    const antes = await observador.esperar((r) => r.rodada?.estado === "emAndamento");
    await Promise.all(amarelos);
    const rodadaId = antes.rodada?.id;
    if (rodadaId === undefined) throw new Error("Sem rodada em andamento");
    const respostasAntes = antes.rodada?.respostas;
    const marca = observador.marca();

    // a Ana tenta pelo socket dela: responder pelo Pedro (CEN-56) e comandar a mesa (CEN-57)
    const recebidas = await tentarPelaAna(ana, { codigo, rodadaId, idPedro });
    expect(recebidas).toEqual([
      { tipo: "erro", erro: "mensagemInvalida" },
      { tipo: "recusa", recusa: { codigo: "semPermissao" } },
      { tipo: "recusa", recusa: { codigo: "semPermissao" } },
      { tipo: "recusa", recusa: { codigo: "semPermissao" } },
    ]);

    // as duas páginas continuam na rodada
    for (const page of [ana, pedro])
      await expect(page.locator("button.botao-rodada")).toBeVisible();
    await expect(tecla(mesa, "PARAR")).toBeVisible();

    // sem espera fixa: o PARAR da mesa é um comando sabido, e tudo o que o observador viu até o
    // retrato `parada` é o que as tentativas da Ana poderiam ter causado
    await tecla(mesa, "PARAR").click();
    const parada = await observador.esperar(
      (r) => r.rodada?.id === rodadaId && r.rodada.estado === "parada",
    );
    const vistos = observador.retratosDesde(marca);
    expect(vistos.at(-1)).toBe(parada);
    for (const r of vistos.slice(0, -1)) {
      expect(r.rodada?.id).toBe(rodadaId);
      expect(r.rodada?.estado).toBe("emAndamento");
    }
    for (const r of vistos) {
      expect(r.rodada?.respostas[idPedro]).toBeUndefined();
      expect(r.jogadores.map((j) => j.participacaoId)).toContain(idPedro);
    }
    expect(parada.rodada?.respostas).toEqual(respostasAntes);
    expect(parada.escalacao).toEqual(expect.arrayContaining([idAna, idPedro]));

    await expect(titulo(mesa)).toHaveText("RODADA PARADA");
    // no celular, a linha compacta do card da rodada (spec R1 §7.4)
    for (const page of [ana, pedro]) await expect(linhaDoCard(page)).toHaveText("RODADA PARADA");
  } finally {
    observador.fechar();
  }
});
