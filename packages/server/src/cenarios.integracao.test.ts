import type { Resposta, Retrato } from "@bdv/domain";
import type { Sql } from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { aleatorioSeguro, novoSegredo } from "./aleatorio.ts";
import { hashToken } from "./auth.ts";
import { conectarBanco } from "./persistencia/postgres.ts";
import {
  type ClienteTeste,
  conectar,
  ORIGEM_TESTE,
  responderQuandoPossivel,
} from "./teste/cliente-ws.ts";
import { type ServidorTeste, subirServidor } from "./teste/servidor.ts";
import { criarOrganizador, envSupabase, limparBanco } from "./teste/supabase.ts";

const CURTOS = { prazoOlaMs: 300, batidaMs: 2500 };
const AVATAR = { estilo: "fun-emoji", semente: "x" };

let sql: Sql;
let dono: { id: string; jwt: string };
let outro: { id: string; jwt: string };
const servidores: ServidorTeste[] = [];
const clientes: ClienteTeste[] = [];

beforeAll(async () => {
  sql = conectarBanco({ urlBanco: envSupabase().urlBanco, prepararConsultas: true });
  [dono, outro] = await Promise.all([criarOrganizador(), criarOrganizador()]);
});

beforeEach(async () => {
  await limparBanco(sql);
});

afterEach(async () => {
  for (const c of clientes.splice(0)) c.fechar();
  await Promise.all(servidores.splice(0).map((s) => s.fechar()));
});

afterAll(async () => {
  await sql?.end();
});

async function subir(overrides: Parameters<typeof subirServidor>[0] = { tempos: CURTOS }) {
  const s = await subirServidor(overrides);
  servidores.push(s);
  return s;
}

/** Fecha antes do `afterEach` (o `fechar` não é idempotente). */
async function derrubar(s: ServidorTeste) {
  servidores.splice(servidores.indexOf(s), 1);
  await s.fechar();
}

function abrir(s: ServidorTeste, codigo: string, ola: Record<string, unknown> | null) {
  const c = conectar(s.urlWs, codigo, ola);
  clientes.push(c);
  return c;
}

function chamar(s: ServidorTeste, metodo: string, caminho: string, jwt = dono.jwt) {
  return fetch(`${s.url}/api${caminho}`, {
    method: metodo,
    headers: { origin: ORIGEM_TESTE, authorization: `Bearer ${jwt}` },
  });
}

/** Cria o jogo pela API. */
async function novoJogo(s: ServidorTeste) {
  const r = await chamar(s, "POST", "/jogos");
  expect(r.status).toBe(201);
  const criado = (await r.json()) as { codigo: string; nome: string; linkTelao: string };
  return { ...criado, segredoTelao: criado.linkTelao.slice(criado.linkTelao.indexOf("#") + 1) };
}

const olaMesa = (jwt = dono.jwt) => ({ tipo: "ola", papel: "organizador", jwt });
const olaJogador = (token: string, jwt?: string) => ({
  tipo: "ola",
  papel: "jogador",
  token,
  ...(jwt !== undefined && { jwt }),
});
const olaTelao = (segredo: string) => ({ tipo: "ola", papel: "telao", segredo });

/** Consome retratos até um que passe no teste. */
async function retrato<T extends Retrato["tipo"]>(
  c: ClienteTeste,
  tipo: T,
  passa: (r: Extract<Retrato, { tipo: T }>) => boolean = () => true,
  prazoMs = 3000,
): Promise<Extract<Retrato, { tipo: T }>> {
  const limite = Date.now() + prazoMs;
  // criado aqui para a falha apontar a linha do teste, e não o timer do cliente
  const falha = new Error(`Sem retrato ${tipo} que passe em ${prazoMs} ms`);
  for (;;) {
    const m = await c.proximo("retrato", Math.max(1, limite - Date.now())).catch(() => {
      throw falha;
    });
    if (m.retrato.tipo !== tipo) continue;
    const r = m.retrato as Extract<Retrato, { tipo: T }>;
    if (passa(r)) return r;
  }
}

type Jogador = { cliente: ClienteTeste; id: string; token: string; nome: string };

/** Entrar → a mesa aceita. */
async function entrar(
  s: ServidorTeste,
  codigo: string,
  mesa: ClienteTeste,
  nome: string,
  token = novoSegredo(),
): Promise<Jogador> {
  const cliente = abrir(s, codigo, olaJogador(token));
  await retrato(cliente, "entrar");
  cliente.mandar({ tipo: "pedirEntrada", nome, avatar: { ...AVATAR, semente: nome } });
  const pedido = await retrato(mesa, "jogo", (r) => r.pedidos.some((p) => p.nome === nome));
  const id = pedido.pedidos.find((p) => p.nome === nome)?.participacaoId ?? "";
  mesa.mandar({ tipo: "aceitar", participacaoId: id });
  await retrato(cliente, "jogo", (r) => r.eu === id);
  return { cliente, id, token, nome };
}

/** Mesa conectada a um jogo novo, com os jogadores aceitos e escalados nessa ordem. */
async function mesaComJogadores(s: ServidorTeste, nomes: string[]) {
  const jogo = await novoJogo(s);
  const mesa = abrir(s, jogo.codigo, olaMesa());
  await retrato(mesa, "jogo");
  const jogadores: Jogador[] = [];
  for (const nome of nomes) jogadores.push(await entrar(s, jogo.codigo, mesa, nome));
  const ids = jogadores.map((j) => j.id);
  mesa.mandar({ tipo: "escalar", participacaoIds: ids });
  await retrato(mesa, "jogo", (r) => r.escalacao.join() === ids.join());
  return { jogo, mesa, jogadores };
}

/** A mesa joga; devolve o id da rodada nova, já visto por cada jogador. */
async function jogar(mesa: ClienteTeste, jogadores: Jogador[], numero: number, comando = "jogar") {
  mesa.mandar({ tipo: comando });
  const r = await retrato(
    mesa,
    "jogo",
    (x) => x.rodada?.numero === numero && x.rodada.estado === "emAndamento",
  );
  const rodadaId = r.rodada?.id ?? "";
  for (const j of jogadores) await retrato(j.cliente, "jogo", (x) => x.rodada?.id === rodadaId);
  return rodadaId;
}

/** O `tempo` sai depois de chegada + amarelo + ms (o anti-trapaça, S-05); o resto, na hora. */
function responder(j: Jogador, rodadaId: string, resposta: Resposta): Promise<void> {
  return responderQuandoPossivel(j.cliente, rodadaId, resposta);
}

const rodadaFechada = (mesa: ClienteTeste, rodadaId: string) =>
  retrato(mesa, "jogo", (r) => r.rodada?.id === rodadaId && r.rodada.estado === "fechada");

async function rodadasNoBanco(codigo: string) {
  return sql<{ id: string; numero: number; estado: string; resultado: unknown }[]>`
    select id, numero, estado, resultado from rodadas where jogo = ${codigo} order by numero`;
}

async function respostasNoBanco(rodadaId: string) {
  const linhas = await sql<{ participacao: string; tipo: string; ms: number | null }[]>`
    select participacao, tipo, ms from respostas where rodada = ${rodadaId}`;
  return Object.fromEntries(linhas.map((l) => [l.participacao, { tipo: l.tipo, ms: l.ms }]));
}

async function estadoRodada(rodadaId: string) {
  const [linha] = await sql<
    { estado: string }[]
  >`select estado from rodadas where id = ${rodadaId}`;
  return linha?.estado ?? null;
}

describe("cenários do servidor", () => {
  it("CEN-50 · rodada inteira com três celulares fica gravada", async () => {
    const s = await subir();
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia", "Caio"]);
    const [ana, bia, caio] = jogadores as [Jogador, Jogador, Jogador];

    const r1 = await jogar(mesa, jogadores, 1);
    await responder(ana, r1, { tipo: "tempo", ms: 412 });
    await responder(bia, r1, { tipo: "queimou" });
    await responder(caio, r1, { tipo: "tempo", ms: 380 });
    const fim = await rodadaFechada(mesa, r1);
    expect(fim.rodada?.resultado).toMatchObject({ tipo: "vencedor", vencedores: [caio.id] });
    expect(fim.rodada?.resultado?.ordem.map((i) => [i.participacaoId, i.posicao])).toEqual([
      [caio.id, 1],
      [ana.id, 2],
      [bia.id, null],
    ]);

    await expect.poll(() => estadoRodada(r1)).toBe("fechada");
    const [rodada] = await rodadasNoBanco(jogo.codigo);
    expect(rodada).toMatchObject({ id: r1, numero: 1, estado: "fechada" });
    expect(rodada?.resultado).toMatchObject({ tipo: "vencedor", vencedores: [caio.id] });
    expect(await respostasNoBanco(r1)).toEqual({
      [ana.id]: { tipo: "tempo", ms: 412 },
      [bia.id]: { tipo: "queimou", ms: null },
      [caio.id]: { tipo: "tempo", ms: 380 },
    });

    // rodada parada: as respostas já dadas ficam gravadas
    const r2 = await jogar(mesa, jogadores, 2);
    await responder(bia, r2, { tipo: "tempo", ms: 290 });
    await retrato(mesa, "jogo", (r) => r.rodada?.respondeu.includes(bia.id) === true);
    mesa.mandar({ tipo: "parar" });
    await retrato(mesa, "jogo", (r) => r.rodada?.id === r2 && r.rodada.estado === "parada");
    await expect.poll(() => estadoRodada(r2)).toBe("parada");
    expect(await respostasNoBanco(r2)).toEqual({ [bia.id]: { tipo: "tempo", ms: 290 } });
  });

  it("CEN-56 · Ninguém joga por outro", async () => {
    const s = await subir();
    const { mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Pedro"]);
    const [ana, pedro] = jogadores as [Jogador, Jogador];
    const r1 = await jogar(mesa, jogadores, 1);

    // o cliente não escolhe em nome de quem responde
    ana.cliente.mandar({
      tipo: "responder",
      rodadaId: r1,
      participacaoId: pedro.id,
      resposta: { tipo: "tempo", ms: 100 },
    });
    expect(await ana.cliente.proximo("erro")).toEqual({ tipo: "erro", erro: "mensagemInvalida" });

    await responder(ana, r1, { tipo: "tempo", ms: 300 });
    const r = await retrato(mesa, "jogo", (x) => x.rodada?.respondeu.includes(ana.id) === true);
    expect(r.rodada?.respondeu).toEqual([ana.id]);
    expect(r.rodada?.estado).toBe("emAndamento");

    await expect.poll(() => respostasNoBanco(r1)).toEqual({ [ana.id]: { tipo: "tempo", ms: 300 } });
    expect((await respostasNoBanco(r1))[pedro.id]).toBeUndefined();
  });

  it("CEN-57 · Só o organizador comanda", async () => {
    const s = await subir();
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia"]);
    const [ana, bia] = jogadores as [Jogador, Jogador];
    const r1 = await jogar(mesa, jogadores, 1);
    await expect.poll(() => estadoRodada(r1)).toBe("emAndamento");

    const fotografar = async () => ({
      rodadas: await rodadasNoBanco(jogo.codigo),
      respostas: await respostasNoBanco(r1),
      participacoes: await sql`
        select id, estado, nome from participacoes where jogo = ${jogo.codigo} order by ordem`,
      escalacao: await sql`select escalacao from jogos where codigo = ${jogo.codigo}`,
    });
    const antes = await fotografar();

    for (const comando of [
      { tipo: "jogar" },
      { tipo: "parar" },
      { tipo: "tirarDoJogo", participacaoId: bia.id },
    ]) {
      ana.cliente.mandar(comando);
      expect(await ana.cliente.proximo("recusa")).toEqual({
        tipo: "recusa",
        recusa: { codigo: "semPermissao" },
      });
    }

    // barreira: um comando da mesa depois das recusas; quando ele chega ao banco, a fila já
    // gravou tudo o que viesse antes
    mesa.mandar({ tipo: "renomearJogo", nome: "Barreira" });
    await expect
      .poll(async () => (await sql`select nome from jogos where codigo = ${jogo.codigo}`)[0]?.nome)
      .toBe("Barreira");
    expect(await fotografar()).toEqual(antes);
    expect(antes.rodadas).toHaveLength(1);
    expect(antes.participacoes.map((p) => p.estado)).toEqual(["ativo", "ativo"]);
  });

  it("CEN-42 · Mesa fecha no meio", async () => {
    const s = await subir();
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia", "Caio"]);
    const [ana, bia, caio] = jogadores as [Jogador, Jogador, Jogador];
    const r1 = await jogar(mesa, jogadores, 1);

    mesa.fechar();
    await mesa.fechou;
    await responder(ana, r1, { tipo: "tempo", ms: 500 });
    await responder(bia, r1, { tipo: "tempo", ms: 450 });
    await responder(caio, r1, { tipo: "naoApertou" });
    // os celulares veem a rodada fechar sem a mesa
    await retrato(ana.cliente, "jogo", (r) => r.rodada?.id === r1 && r.rodada.estado === "fechada");
    await expect.poll(() => estadoRodada(r1)).toBe("fechada");

    const nova = abrir(s, jogo.codigo, olaMesa());
    const r = await retrato(nova, "jogo");
    expect(r.rodada).toMatchObject({ id: r1, estado: "fechada" });
    expect(r.rodada?.resultado).toMatchObject({ tipo: "vencedor", vencedores: [bia.id] });
    expect(r.escalacao).toEqual([ana.id, bia.id, caio.id]);
    expect(r.jogadores.map((j) => j.presenca)).toEqual(["online", "online", "online"]);
  });

  it("recarga: reiniciar o servidor devolve jogadores, placar e rodadas", async () => {
    const s = await subir();
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia", "Caio"]);
    const [ana, bia, caio] = jogadores as [Jogador, Jogador, Jogador];

    // 1. uma rodada inteira
    const r1 = await jogar(mesa, jogadores, 1);
    await responder(ana, r1, { tipo: "tempo", ms: 333 });
    await responder(bia, r1, { tipo: "tempo", ms: 444 });
    await responder(caio, r1, { tipo: "queimou" });
    await rodadaFechada(mesa, r1);

    // 2. outra começa; só a Bia responde antes da queda
    const r2 = await jogar(mesa, jogadores, 2);
    await responder(bia, r2, { tipo: "tempo", ms: 210 });
    await expect.poll(() => respostasNoBanco(r2)).toEqual({ [bia.id]: { tipo: "tempo", ms: 210 } });
    expect(await estadoRodada(r2)).toBe("emAndamento");

    // 3. derruba sem esperar o fim da rodada
    await derrubar(s);
    await mesa.fechou;
    expect(await estadoRodada(r2)).toBe("emAndamento");

    // 4. servidor novo sobre o mesmo banco
    const s2 = await subir();
    const nova = abrir(s2, jogo.codigo, olaMesa());
    const r = await retrato(nova, "jogo");

    // 5. jogadores (offline, na ordem, com avatar), escalação, placar e rodadas
    expect(r.jogadores).toEqual(
      [ana, bia, caio].map((j) => ({
        participacaoId: j.id,
        nome: j.nome,
        avatar: { ...AVATAR, semente: j.nome },
        presenca: "offline",
        vistoPorUltimo: expect.any(Number),
      })),
    );
    expect(r.escalacao).toEqual([ana.id, bia.id, caio.id]);
    expect(r.placar.find((p) => p.participacaoId === ana.id)).toMatchObject({
      vitorias: 1,
      melhorMs: 333,
    });
    expect(r.ultimosVencedores).toEqual([expect.objectContaining({ participacaoId: ana.id })]);
    expect(r.rodada).toMatchObject({ id: r2, numero: 2, estado: "parada", respondeu: [bia.id] });
    expect(r.rodada?.resultado).toMatchObject({ tipo: "parada", vencedores: [] });
    expect(r.rodada?.resultado?.ordem.map((i) => i.participacaoId)).toEqual([bia.id]);

    // a rodada 1 segue fechada e a 2 fica gravada como parada
    await expect.poll(() => estadoRodada(r2)).toBe("parada");
    expect((await rodadasNoBanco(jogo.codigo)).map((x) => [x.id, x.estado])).toEqual([
      [r1, "fechada"],
      [r2, "parada"],
    ]);
    expect(await respostasNoBanco(r1)).toEqual({
      [ana.id]: { tipo: "tempo", ms: 333 },
      [bia.id]: { tipo: "tempo", ms: 444 },
      [caio.id]: { tipo: "queimou", ms: null },
    });

    // quem volta com o mesmo token é a mesma participação
    const volta = abrir(s2, jogo.codigo, olaJogador(ana.token));
    expect((await retrato(volta, "jogo")).eu).toBe(ana.id);
    await retrato(nova, "jogo", (x) => x.jogadores[0]?.presenca === "online");
  });

  it("recarga com desempate parado devolve o empate pendente", async () => {
    const s = await subir();
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia"]);
    const [ana, bia] = jogadores as [Jogador, Jogador];

    const r1 = await jogar(mesa, jogadores, 1);
    await responder(ana, r1, { tipo: "tempo", ms: 300 });
    await responder(bia, r1, { tipo: "tempo", ms: 300 });
    const empatada = await rodadaFechada(mesa, r1);
    expect(empatada.rodada?.resultado).toMatchObject({ tipo: "empate", empate: "pendente" });

    const r2 = await jogar(mesa, jogadores, 2, "desempatar");
    await expect.poll(() => estadoRodada(r2)).toBe("emAndamento");
    const [, desempate] = await rodadasNoBanco(jogo.codigo);
    expect(desempate).toMatchObject({ id: r2, estado: "emAndamento" });
    await derrubar(s);

    const s2 = await subir();
    const nova = abrir(s2, jogo.codigo, olaMesa());
    const r = await retrato(nova, "jogo");
    expect(r.rodada).toMatchObject({ id: r2, estado: "parada", desempateDe: r1 });
    expect(r.empate).toMatchObject({ rodadaId: r1, vencedores: [ana.id, bia.id] });

    await expect.poll(() => estadoRodada(r2)).toBe("parada");
    const [original] = await rodadasNoBanco(jogo.codigo);
    expect(original?.resultado).toMatchObject({ tipo: "empate", empate: "pendente" });

    // com os dois de volta, o empate pendente ainda se decide
    for (const j of [ana, bia]) {
      const volta = abrir(s2, jogo.codigo, olaJogador(j.token));
      await retrato(volta, "jogo", (x) => x.eu === j.id);
    }
    await retrato(nova, "jogo", (x) => x.empate?.bloqueio === null);
    nova.mandar({ tipo: "desempatar" });
    const terceira = await retrato(nova, "jogo", (x) => x.rodada?.numero === 3);
    expect(terceira.rodada).toMatchObject({ estado: "emAndamento", desempateDe: r1 });
    expect(terceira.rodada?.escalados).toEqual([ana.id, bia.id]);
  });

  it("nenhum log contém segredo", async () => {
    let quebrar = false;
    const s = await subir({
      tempos: CURTOS,
      aleatorio: () => {
        if (quebrar) throw new Error("sorteio quebrado");
        return aleatorioSeguro();
      },
    });
    const { jogo, mesa, jogadores } = await mesaComJogadores(s, ["Ana", "Bia", "Caio"]);
    const segredos: string[] = [dono.jwt, outro.jwt, jogo.segredoTelao];
    for (const j of jogadores) segredos.push(j.token, hashToken(j.token));

    // telão certo, errado e trocado
    const telao = abrir(s, jogo.codigo, olaTelao(jogo.segredoTelao));
    await retrato(telao, "jogo");
    telao.mandar({ tipo: "jogar" });
    await telao.proximo("recusa");
    const errado = novoSegredo();
    segredos.push(errado);
    expect(await abrir(s, jogo.codigo, olaTelao(errado)).fechou).toBe(4404);
    const troca = await chamar(s, "POST", `/jogos/${jogo.codigo}/telao`);
    const novoLink = ((await troca.json()) as { link: string }).link;
    segredos.push(novoLink.slice(novoLink.indexOf("#") + 1));
    expect(await telao.fechou).toBe(4404);

    // JWT de outra conta na mesa e na API; JWT no celular
    expect(await abrir(s, jogo.codigo, olaMesa(outro.jwt)).fechou).toBe(4404);
    expect((await chamar(s, "GET", `/jogos/${jogo.codigo}/telao`, outro.jwt)).status).toBe(404);
    expect((await chamar(s, "GET", "/jogos", `${dono.jwt}x`)).status).toBe(401);
    const tokenDono = novoSegredo();
    segredos.push(tokenDono, hashToken(tokenDono));
    const celularDono = abrir(s, jogo.codigo, olaJogador(tokenDono, dono.jwt));
    await retrato(celularDono, "entrar");

    // uma rodada, mensagens inválidas e um erro interno que vai para o log
    const r1 = await jogar(mesa, jogadores, 1);
    for (const [i, j] of jogadores.entries())
      await responder(j, r1, { tipo: "tempo", ms: 200 + i });
    await rodadaFechada(mesa, r1);
    const [ana] = jogadores as [Jogador];
    ana.cliente.mandar("{nao é json");
    await ana.cliente.proximo("erro");
    quebrar = true;
    mesa.mandar({ tipo: "jogar" });
    expect(await mesa.proximo("erro")).toEqual({ tipo: "erro", erro: "interno" });
    await derrubar(s);

    expect(s.linhasDoLog.some((l) => l.includes("sorteio quebrado"))).toBe(true);
    for (const linha of s.linhasDoLog)
      for (const segredo of segredos) expect(linha.includes(segredo)).toBe(false);
  });
});
