import { criarJogo, nomePadraoJogo, type Retrato } from "@bdv/domain";
import type { Sql } from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { aleatorioSeguro, novoSegredo } from "./aleatorio.ts";
import { criarVerificadorJwt } from "./auth.ts";
import { LIMITES_PADRAO } from "./limite.ts";
import { conectarBanco, criarRepositorioPostgres } from "./persistencia/postgres.ts";
import type { Repositorio } from "./persistencia/repositorio.ts";
import { type ClienteTeste, conectar, ORIGEM_TESTE } from "./teste/cliente-ws.ts";
import { type ServidorTeste, subirServidor } from "./teste/servidor.ts";
import { criarOrganizador, envSupabase, limparBanco } from "./teste/supabase.ts";

const CURTOS = { prazoOlaMs: 300, batidaMs: 2500 };
const AVATAR = { estilo: "fun-emoji", semente: "x" };
const CODIGO_VALIDO = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/;

let sql: Sql;
let repo: Repositorio;
let dono: { id: string; jwt: string };
let outro: { id: string; jwt: string };
const servidores: ServidorTeste[] = [];
const clientes: ClienteTeste[] = [];

beforeAll(async () => {
  sql = conectarBanco({ urlBanco: envSupabase().urlBanco, prepararConsultas: true });
  repo = criarRepositorioPostgres(sql);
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

function abrir(s: ServidorTeste, codigo: string, ola: Record<string, unknown> | null) {
  const c = conectar(s.urlWs, codigo, ola);
  clientes.push(c);
  return c;
}

/** Chamada à API com a origem do `web` e, se houver, o JWT. Objeto vai como JSON. */
function chamar(
  s: ServidorTeste,
  metodo: string,
  caminho: string,
  p: { jwt?: string | null; corpo?: unknown } = {},
): Promise<Response> {
  const jwt = p.jwt === undefined ? dono.jwt : p.jwt;
  const headers: Record<string, string> = { origin: ORIGEM_TESTE };
  if (jwt !== null) headers.authorization = `Bearer ${jwt}`;
  let body: string | undefined;
  if (p.corpo !== undefined) {
    headers["content-type"] = "application/json";
    body = typeof p.corpo === "string" ? p.corpo : JSON.stringify(p.corpo);
  }
  return fetch(`${s.url}/api${caminho}`, { method: metodo, headers, ...(body && { body }) });
}

type Criado = { codigo: string; nome: string; linkTelao: string };

async function criar(s: ServidorTeste, jwt = dono.jwt): Promise<Criado> {
  const r = await chamar(s, "POST", "/jogos", { jwt });
  expect(r.status).toBe(201);
  return (await r.json()) as Criado;
}

const segredoDe = (link: string) => link.slice(link.indexOf("#") + 1);

const olaMesa = (jwt = dono.jwt) => ({ tipo: "ola", papel: "organizador", jwt });
const olaJogador = (token: string) => ({ tipo: "ola", papel: "jogador", token });
const olaTelao = (segredo: string) => ({ tipo: "ola", papel: "telao", segredo });
const pedir = (nome: string) => ({ tipo: "pedirEntrada", nome, avatar: AVATAR });

/** Consome retratos até um que passe no teste. */
async function retrato<T extends Retrato["tipo"]>(
  c: ClienteTeste,
  tipo: T,
  passa: (r: Extract<Retrato, { tipo: T }>) => boolean = () => true,
  prazoMs = 3000,
): Promise<Extract<Retrato, { tipo: T }>> {
  const limite = Date.now() + prazoMs;
  for (;;) {
    const m = await c.proximo("retrato", Math.max(1, limite - Date.now()));
    if (m.retrato.tipo !== tipo) continue;
    const r = m.retrato as Extract<Retrato, { tipo: T }>;
    if (passa(r)) return r;
  }
}

/** Jogador que pediu entrada; a mesa vê o pedido. Devolve o socket e o id da participação. */
async function jogadorPendente(s: ServidorTeste, codigo: string, mesa: ClienteTeste, nome: string) {
  const jogador = abrir(s, codigo, olaJogador(novoSegredo()));
  await retrato(jogador, "entrar");
  jogador.mandar(pedir(nome));
  await retrato(jogador, "aguardando");
  const pedido = await retrato(mesa, "jogo", (r) => r.pedidos.some((p) => p.nome === nome));
  const id = pedido.pedidos.find((p) => p.nome === nome)?.participacaoId ?? "";
  return { jogador, id };
}

describe("criar e listar", () => {
  it("CEN-02 · criar jogo com nome automático", async () => {
    const s = await subir();
    const antes = Date.now();
    const resposta = await chamar(s, "POST", "/jogos");
    const depois = Date.now();
    expect(resposta.status).toBe(201);
    // leva o segredo do telão: nada de cache no caminho
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    const criado = (await resposta.json()) as Criado;
    expect([nomePadraoJogo(antes), nomePadraoJogo(depois)]).toContain(criado.nome);
    expect(criado.codigo).toMatch(CODIGO_VALIDO);
    expect(criado.linkTelao).toBe(
      `${ORIGEM_TESTE}/t/${criado.codigo}#${segredoDe(criado.linkTelao)}`,
    );
    expect(segredoDe(criado.linkTelao).length).toBeGreaterThanOrEqual(22);
    // o telão do link entra no jogo criado
    const telao = abrir(s, criado.codigo, olaTelao(segredoDe(criado.linkTelao)));
    expect(await retrato(telao, "jogo")).toMatchObject({ codigo: criado.codigo });
  });

  it("CEN-05 · códigos nunca se repetem", async () => {
    // "22222" é o código de um aleatório que dá 0 nas cinco letras
    const estado = criarJogo({ codigo: "22222", nome: "Antigo" });
    await repo.criarJogo({ estado, organizadorId: dono.id, segredoTelao: novoSegredo(), agora: 0 });
    await repo.marcarApagado("22222", Date.now());
    let zeros = 5;
    const s = await subir({
      tempos: CURTOS,
      aleatorio: () => {
        if (zeros > 0) {
          zeros -= 1;
          return 0;
        }
        return aleatorioSeguro();
      },
    });
    const criado = await criar(s);
    expect(zeros).toBe(0);
    expect(criado.codigo).not.toBe("22222");
    expect(criado.codigo).toMatch(CODIGO_VALIDO);

    // todas as 10 tentativas colidindo: 503 semCodigo
    const sempreZero = await subir({ tempos: CURTOS, aleatorio: () => 0 });
    const r = await chamar(sempreZero, "POST", "/jogos");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erro: "semCodigo" });
  });

  it("CEN-01 · CEN-04 · lista só os próprios, sem apagados", async () => {
    const s = await subir();
    const a = await criar(s);
    const b = await criar(s);
    const deOutro = await criar(s, outro.jwt);
    const apagar = await chamar(s, "DELETE", `/jogos/${b.codigo}`, {
      corpo: { confirmacao: b.codigo },
    });
    expect(apagar.status).toBe(204);

    const r = await chamar(s, "GET", "/jogos");
    expect(r.status).toBe(200);
    const lista = (await r.json()) as unknown[];
    expect(lista).toEqual([
      {
        codigo: a.codigo,
        nome: a.nome,
        encerrado: false,
        rodadas: 0,
        criadoEm: expect.any(Number),
      },
    ]);
    const doOutro = (await (await chamar(s, "GET", "/jogos", { jwt: outro.jwt })).json()) as {
      codigo: string;
    }[];
    expect(doOutro.map((j) => j.codigo)).toEqual([deOutro.codigo]);
  });
});

describe("renomear, encerrar e apagar", () => {
  it("CEN-03 · renomear chega aos sockets abertos", async () => {
    const s = await subir();
    const { codigo } = await criar(s);
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    // o código da URL é normalizado (CEN-08)
    const r = await chamar(s, "PATCH", `/jogos/${codigo.toLowerCase()}`, {
      corpo: { nome: "  Ceia   de Natal " },
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ nome: "Ceia de Natal" });
    await retrato(mesa, "jogo", (x) => x.nomeJogo === "Ceia de Natal");
    // a gravação vai pela fila, depois do retrato: a lista alcança logo em seguida
    await expect.poll(() => nomeNaLista(s, codigo)).toBe("Ceia de Natal");
  });

  it("renomear jogo encerrado é 409 e nome vazio é 422", async () => {
    const s = await subir();
    const { codigo } = await criar(s);
    const vazio = await chamar(s, "PATCH", `/jogos/${codigo}`, { corpo: { nome: "   " } });
    expect(vazio.status).toBe(422);
    expect(await vazio.json()).toEqual({ erro: "nomeInvalido" });
    expect((await chamar(s, "POST", `/jogos/${codigo}/encerrar`)).status).toBe(200);
    const encerrado = await chamar(s, "PATCH", `/jogos/${codigo}`, { corpo: { nome: "Outro" } });
    expect(encerrado.status).toBe(409);
    expect(await encerrado.json()).toEqual({ erro: "jogoEncerrado" });
    // encerrar de novo também
    const deNovo = await chamar(s, "POST", `/jogos/${codigo}/encerrar`);
    expect(deNovo.status).toBe(409);
  });

  it("CEN-54 · encerrar", async () => {
    const s = await subir();
    const { codigo, nome } = await criar(s);
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const aceito = await jogadorPendente(s, codigo, mesa, "Ana");
    mesa.mandar({ tipo: "aceitar", participacaoId: aceito.id });
    await retrato(aceito.jogador, "jogo", (r) => r.eu === aceito.id);
    const pendente = await jogadorPendente(s, codigo, mesa, "Bia");

    const r = await chamar(s, "POST", `/jogos/${codigo}/encerrar`);
    expect(r.status).toBe(200);
    expect(await pendente.jogador.fechou).toBe(4404);
    const fim = await retrato(aceito.jogador, "fim");
    expect(fim.nomeJogo).toBe(nome);
    await retrato(mesa, "fim");
    await expect
      .poll(async () => {
        const lista = (await (await chamar(s, "GET", "/jogos")).json()) as { encerrado: boolean }[];
        return lista[0]?.encerrado;
      })
      .toBe(true);
  });

  it("CEN-55 · apagar exige o nome ou o código", async () => {
    const s = await subir();
    const { codigo, nome } = await criar(s);
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const { jogador } = await jogadorPendente(s, codigo, mesa, "Ana");

    const errado = await chamar(s, "DELETE", `/jogos/${codigo}`, {
      corpo: { confirmacao: "outra coisa" },
    });
    expect(errado.status).toBe(422);
    expect(await errado.json()).toEqual({ erro: "confirmacao" });

    // o nome, sem diferenciar maiúsculas nem espaços
    const certo = await chamar(s, "DELETE", `/jogos/${codigo}`, {
      corpo: { confirmacao: ` ${nome.toUpperCase()} ` },
    });
    expect(certo.status).toBe(204);
    expect(await mesa.fechou).toBe(4410);
    expect(await jogador.fechou).toBe(4410);
    expect(await abrir(s, codigo, olaMesa()).fechou).toBe(4404);
    expect((await chamar(s, "GET", `/jogos/${codigo}/telao`)).status).toBe(404);
    const deNovo = await chamar(s, "DELETE", `/jogos/${codigo}`, {
      corpo: { confirmacao: codigo },
    });
    expect(deNovo.status).toBe(404);

    // pelo código (em minúsculas) também vale
    const outroJogo = await criar(s);
    const peloCodigo = await chamar(s, "DELETE", `/jogos/${outroJogo.codigo}`, {
      corpo: { confirmacao: outroJogo.codigo.toLowerCase() },
    });
    expect(peloCodigo.status).toBe(204);
  });

  it("CEN-55 · apagar marca jogos.apagado_em, tira o jogo do listarJogos e o carregar devolve apagado", async () => {
    const s = await subir();
    const { codigo } = await criar(s);
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const ids: string[] = [];
    const jogadores: ClienteTeste[] = [];
    for (const nome of ["Ana", "Pedro"]) {
      const p = await jogadorPendente(s, codigo, mesa, nome);
      mesa.mandar({ tipo: "aceitar", participacaoId: p.id });
      await retrato(p.jogador, "jogo", (r) => r.eu === p.id);
      ids.push(p.id);
      jogadores.push(p.jogador);
    }
    mesa.mandar({ tipo: "escalar", participacaoIds: ids });
    await retrato(mesa, "jogo", (r) => r.escalacao.length === 2);
    mesa.mandar({ tipo: "jogar" });
    const emAndamento = await retrato(mesa, "jogo", (r) => r.rodada?.estado === "emAndamento");
    const rodadaId = emAndamento.rodada?.id ?? "";
    // os dois queimam: a rodada fecha na hora
    for (const j of jogadores) {
      j.mandar({ tipo: "responder", rodadaId, resposta: { tipo: "queimou" } });
    }
    await retrato(mesa, "jogo", (r) => r.rodada?.estado === "fechada");

    // a gravação vai pela fila: espera a rodada e as respostas chegarem ao banco
    const contar = async () => {
      const [r] = await sql<{ rodadas: number; respostas: number }[]>`
        select (select count(*) from rodadas where jogo = ${codigo})::int as rodadas,
          (select count(*) from respostas x join rodadas d on d.id = x.rodada
            where d.jogo = ${codigo})::int as respostas`;
      return r;
    };
    await expect.poll(contar).toEqual({ rodadas: 1, respostas: 2 });

    const r = await chamar(s, "DELETE", `/jogos/${codigo}`, { corpo: { confirmacao: codigo } });
    expect(r.status).toBe(204);
    const [jogo] = await sql<{ apagado_em: Date | null }[]>`
      select apagado_em from jogos where codigo = ${codigo}`;
    expect(jogo?.apagado_em).toBeInstanceOf(Date);
    expect((await repo.listarJogos(dono.id)).map((j) => j.codigo)).not.toContain(codigo);
    expect((await repo.carregarJogo(codigo, Date.now()))?.apagado).toBe(true);
    // só o jogo é marcado: as rodadas e as respostas ficam no banco, inacessíveis pelo jogo
    expect(await contar()).toEqual({ rodadas: 1, respostas: 2 });
  });
});

/** O nome guardado do jogo, pela lista. */
async function nomeNaLista(s: ServidorTeste, codigo: string): Promise<string | undefined> {
  const lista = (await (await chamar(s, "GET", "/jogos")).json()) as {
    codigo: string;
    nome: string;
  }[];
  return lista.find((j) => j.codigo === codigo)?.nome;
}

describe("telão", () => {
  it("telão: ler devolve o mesmo link; trocar mata o antigo", async () => {
    const s = await subir();
    const criado = await criar(s);
    const { codigo } = criado;
    const lido = await chamar(s, "GET", `/jogos/${codigo}/telao`);
    expect(lido.status).toBe(200);
    expect(lido.headers.get("cache-control")).toBe("no-store");
    // o link dos jogadores vem junto, do URL_WEB (R1 §7.5)
    const linkJogadores = `${ORIGEM_TESTE}/${codigo}`;
    expect(await lido.json()).toEqual({ link: criado.linkTelao, linkJogadores });
    const deNovo = await chamar(s, "GET", `/jogos/${codigo}/telao`);
    expect(await deNovo.json()).toEqual({ link: criado.linkTelao, linkJogadores });

    const antigo = segredoDe(criado.linkTelao);
    const telao = abrir(s, codigo, olaTelao(antigo));
    await retrato(telao, "jogo");
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");

    const trocado = await chamar(s, "POST", `/jogos/${codigo}/telao`);
    expect(trocado.status).toBe(200);
    expect(trocado.headers.get("cache-control")).toBe("no-store");
    const { link } = (await trocado.json()) as { link: string };
    expect(link).toMatch(new RegExp(`^${ORIGEM_TESTE}/t/${codigo}#.{22,}$`));
    expect(link).not.toBe(criado.linkTelao);
    expect(await telao.fechou).toBe(4404);

    // o antigo já não entra, o novo entra, e a mesa segue aberta
    expect(await abrir(s, codigo, olaTelao(antigo)).fechou).toBe(4404);
    const novo = abrir(s, codigo, olaTelao(segredoDe(link)));
    await retrato(novo, "jogo");
    expect(await (await chamar(s, "GET", `/jogos/${codigo}/telao`)).json()).toEqual({
      link,
      linkJogadores,
    });
    mesa.mandar({ tipo: "renomearJogo", nome: "Ceia" });
    await retrato(mesa, "jogo", (r) => r.nomeJogo === "Ceia");

    // o segredo novo ficou no banco: outro processo também o lê
    const outroProcesso = await subir();
    const doBanco = await chamar(outroProcesso, "GET", `/jogos/${codigo}/telao`);
    expect(await doBanco.json()).toEqual({ link, linkJogadores });

    // nenhum dos dois segredos vai para o log
    for (const servidor of [s, outroProcesso]) {
      const log = servidor.linhasDoLog.join("\n");
      expect(log).not.toContain(antigo);
      expect(log).not.toContain(segredoDe(link));
    }
  });
});

describe("erros", () => {
  it("401 sem JWT, 404 para jogo de outro, 413 para corpo grande, 400 para corpo inválido, 429 no limite", async () => {
    const s = await subir();
    const { codigo } = await criar(s);

    for (const jwt of [null, "lixo", outro.jwt.slice(0, -4)]) {
      const r = await chamar(s, "GET", "/jogos", { jwt });
      expect({ jwt, status: r.status }).toEqual({ jwt, status: 401 });
      expect(await r.json()).toEqual({ erro: "naoAutenticado" });
    }
    const semBearer = await fetch(`${s.url}/api/jogos`, { headers: { authorization: dono.jwt } });
    expect(semBearer.status).toBe(401);

    const casos404: [string, string, unknown?][] = [
      ["GET", `/jogos/${codigo}/telao`],
      ["POST", `/jogos/${codigo}/telao`],
      ["PATCH", `/jogos/${codigo}`, { nome: "Meu" }],
      ["POST", `/jogos/${codigo}/encerrar`],
      ["DELETE", `/jogos/${codigo}`, { confirmacao: codigo }],
    ];
    for (const [metodo, caminho, corpo] of casos404) {
      const r = await chamar(s, metodo, caminho, { jwt: outro.jwt, corpo });
      expect({ metodo, caminho, status: r.status }).toEqual({ metodo, caminho, status: 404 });
      expect(await r.json()).toEqual({ erro: "naoExiste" });
    }
    // inexistente e malformado respondem igual
    for (const c of ["22222", "xx", "K7M4"]) {
      const r = await chamar(s, "GET", `/jogos/${c}/telao`);
      expect({ c, status: r.status }).toEqual({ c, status: 404 });
      expect(await r.json()).toEqual({ erro: "naoExiste" });
    }
    // o jogo do dono segue intacto
    expect(await nomeNaLista(s, codigo)).toBeDefined();

    const grande = await chamar(s, "PATCH", `/jogos/${codigo}`, {
      corpo: { nome: "x".repeat(17_000) },
    });
    expect(grande.status).toBe(413);
    expect(await grande.json()).toEqual({ erro: "corpoGrande" });

    const invalidos: [string, unknown][] = [
      ["PATCH", "{quebrado"],
      ["PATCH", { nome: 123 }],
      ["PATCH", { nome: "Ok", extra: 1 }],
      ["PATCH", { nome: "x".repeat(401) }],
      ["PATCH", []],
      ["DELETE", {}],
      ["DELETE", { confirmacao: ["a"] }],
    ];
    for (const [metodo, corpo] of invalidos) {
      const r = await chamar(s, metodo, `/jogos/${codigo}`, { corpo });
      expect({ corpo, status: r.status }).toEqual({ corpo, status: 400 });
      expect(await r.json()).toEqual({ erro: "corpoInvalido" });
    }
    // sem corpo nenhum também
    const semCorpo = await chamar(s, "DELETE", `/jogos/${codigo}`);
    expect(semCorpo.status).toBe(400);
    expect(await nomeNaLista(s, codigo)).toBeDefined();

    // o limite conta toda resposta, inclusive as 401
    const limitado = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const { capacidade } = LIMITES_PADRAO.http;
    const respostas = await Promise.all(
      Array.from({ length: capacidade }, () => chamar(limitado, "GET", "/jogos", { jwt: null })),
    );
    expect(respostas.every((r) => r.status === 401)).toBe(true);
    const estourou = await chamar(limitado, "GET", "/jogos");
    expect(estourou.status).toBe(429);
    expect(await estourou.json()).toEqual({ erro: "limite" });
    const espera = Number(estourou.headers.get("retry-after"));
    expect(Number.isInteger(espera) && espera >= 1).toBe(true);
    // a saúde fica fora do limite
    expect((await fetch(`${limitado.url}/saude`)).status).toBe(200);
  });

  it("429 e 413 levam cabeçalhos CORS", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const { codigo } = await criar(s);
    const grande = await chamar(s, "PATCH", `/jogos/${codigo}`, {
      corpo: { nome: "x".repeat(17_000) },
    });
    expect(grande.status).toBe(413);
    expect(grande.headers.get("access-control-allow-origin")).toBe(ORIGEM_TESTE);

    // origem fora da lista não ganha o cabeçalho
    const estranha = await fetch(`${s.url}/api/jogos`, {
      headers: { origin: "https://malicioso.teste", authorization: `Bearer ${dono.jwt}` },
    });
    expect(estranha.headers.get("access-control-allow-origin")).toBeNull();

    const preflight = () =>
      fetch(`${s.url}/api/jogos`, {
        method: "OPTIONS",
        headers: {
          origin: ORIGEM_TESTE,
          "access-control-request-method": "PATCH",
          "access-control-request-headers": "authorization,content-type",
        },
      });
    const antes = await preflight();
    expect(antes.status).toBe(204);
    expect(antes.headers.get("access-control-allow-origin")).toBe(ORIGEM_TESTE);
    expect(antes.headers.get("access-control-allow-methods")).toContain("PATCH");
    expect(antes.headers.get("access-control-allow-headers")?.toLowerCase()).toContain(
      "authorization",
    );

    // já gastou 3 fichas (criar, 413, origem estranha)
    for (let i = 0; i < LIMITES_PADRAO.http.capacidade - 3; i += 1)
      await chamar(s, "GET", "/jogos", { jwt: null });
    const estourou = await chamar(s, "GET", "/jogos");
    expect(estourou.status).toBe(429);
    expect(estourou.headers.get("access-control-allow-origin")).toBe(ORIGEM_TESTE);
    expect(estourou.headers.get("access-control-expose-headers")?.toLowerCase()).toContain(
      "retry-after",
    );
    // o OPTIONS responde no CORS, sem contar no limite
    const depois = await preflight();
    expect(depois.status).toBe(204);
    expect(depois.headers.get("access-control-allow-origin")).toBe(ORIGEM_TESTE);
  });

  it("banco fora devolve 503 bancoIndisponivel", async () => {
    const s = await subir({
      tempos: CURTOS,
      urlBanco: "postgres://postgres:postgres@127.0.0.1:1/postgres",
    });
    const casos: [string, string, unknown?][] = [
      ["POST", "/jogos"],
      ["GET", "/jogos"],
      ["GET", "/jogos/K7M4Q/telao"],
      ["POST", "/jogos/K7M4Q/telao"],
      ["PATCH", "/jogos/K7M4Q", { nome: "Ceia" }],
      ["POST", "/jogos/K7M4Q/encerrar"],
      ["DELETE", "/jogos/K7M4Q", { confirmacao: "K7M4Q" }],
    ];
    for (const [metodo, caminho, corpo] of casos) {
      const r = await chamar(s, metodo, caminho, { corpo });
      expect({ metodo, caminho, status: r.status }).toEqual({ metodo, caminho, status: 503 });
      expect(await r.json()).toEqual({ erro: "bancoIndisponivel" });
    }
    const log = s.linhasDoLog.join("\n");
    expect(log).not.toContain(dono.jwt);
    const avisos = s.linhasDoLog.filter((l) => l.includes('"bancoIndisponivel"'));
    expect(avisos.length).toBeGreaterThanOrEqual(casos.length);
    expect(log).toContain('"rota":"/api/jogos/:codigo/telao"');
  });
  it("JWKS fora do ar devolve 503 bancoIndisponivel, não 401", async () => {
    const s = await subir({
      tempos: CURTOS,
      verificarJwt: criarVerificadorJwt("http://127.0.0.1:1"),
    });
    const r = await chamar(s, "GET", "/jogos");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erro: "bancoIndisponivel" });
  });
});
