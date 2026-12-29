import {
  CONFIG_JOGO_PADRAO,
  type ConfigJogo,
  criarJogo,
  gerarCodigo,
  type Retrato,
  reduzir,
} from "@bdv/domain";
import type { Sql } from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { aleatorioSeguro, novoSegredo } from "./aleatorio.ts";
import { criarVerificadorJwt } from "./auth.ts";
import { LIMITES_PADRAO } from "./limite.ts";
import { conectarBanco, criarRepositorioPostgres } from "./persistencia/postgres.ts";
import type { Repositorio } from "./persistencia/repositorio.ts";
import { type ClienteTeste, conectar } from "./teste/cliente-ws.ts";
import { LIMITES_ALTOS, type ServidorTeste, subirServidor } from "./teste/servidor.ts";
import { criarOrganizador, envSupabase, jwtVencido, limparBanco } from "./teste/supabase.ts";

const CURTOS = { prazoOlaMs: 300, batidaMs: 2500 };
const AVATAR = { estilo: "fun-emoji", semente: "x" };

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

async function novoJogo(p: { codigo?: string; config?: Partial<ConfigJogo> } = {}) {
  const codigo = p.codigo ?? gerarCodigo(aleatorioSeguro);
  const estado = criarJogo({
    codigo,
    nome: "Natal 2026",
    config: { ...CONFIG_JOGO_PADRAO, ...p.config },
  });
  const segredoTelao = novoSegredo();
  const criado = await repo.criarJogo({
    estado,
    organizadorId: dono.id,
    segredoTelao,
    agora: Date.now(),
  });
  expect(criado).toBe("ok");
  return { codigo, segredoTelao, estado };
}

const olaMesa = (jwt = dono.jwt) => ({ tipo: "ola", papel: "organizador", jwt });
const olaJogador = (token: string, jwt?: string) => ({
  tipo: "ola",
  papel: "jogador",
  token,
  ...(jwt !== undefined && { jwt }),
});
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

/** Mesa e um jogador aceito. Devolve o id da participação. */
async function jogadorAceito(s: ServidorTeste, codigo: string, mesa: ClienteTeste, nome: string) {
  const token = novoSegredo();
  const jogador = abrir(s, codigo, olaJogador(token));
  await retrato(jogador, "entrar");
  jogador.mandar(pedir(nome));
  const pedido = await retrato(mesa, "jogo", (r) => r.pedidos.some((p) => p.nome === nome));
  const id = pedido.pedidos.find((p) => p.nome === nome)?.participacaoId ?? "";
  mesa.mandar({ tipo: "aceitar", participacaoId: id });
  await retrato(jogador, "jogo", (r) => r.eu === id);
  return { jogador, id, token };
}

/** Status do upgrade recusado. */
function statusDoUpgrade(urlWs: string, codigo: string, origin?: string): Promise<number> {
  return new Promise((resolver, rejeitar) => {
    const ws = new WebSocket(`${urlWs}/ws/${codigo}`, origin === undefined ? {} : { origin });
    ws.on("unexpected-response", (_req, res) => {
      resolver(res.statusCode ?? 0);
      ws.terminate();
    });
    ws.on("open", () => {
      ws.terminate();
      rejeitar(new Error("O upgrade foi aceito"));
    });
    ws.on("error", () => {});
  });
}

describe("aperto de mão", () => {
  it("sem ola no prazo fecha 4408; ola malformado fecha 4400", async () => {
    const s = await subir({ tempos: { prazoOlaMs: 300, batidaMs: 2500 } });
    const { codigo } = await novoJogo();
    const inicio = Date.now();
    expect(await abrir(s, codigo, null).fechou).toBe(4408);
    expect(Date.now() - inicio).toBeLessThan(2000);
    // ola fora do schema também
    expect(await abrir(s, codigo, { tipo: "ola", papel: "rei" }).fechou).toBe(4400);
  });

  it("Origin ausente ou fora da lista é recusada", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    expect(await statusDoUpgrade(s.urlWs, codigo)).toBe(403);
    expect(await statusDoUpgrade(s.urlWs, codigo, "https://malicioso.teste")).toBe(403);
    // a origem certa passa
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
  });

  it("CEN-10 · CEN-11 · resposta uniforme", async () => {
    const s = await subir();
    const existente = await novoJogo();
    const apagado = await novoJogo();
    await repo.marcarApagado(apagado.codigo, Date.now());
    const encerrado = await novoJogo();
    const fim = reduzir(
      encerrado.estado,
      { tipo: "organizador" },
      { tipo: "encerrar" },
      Date.now(),
    );
    if (!fim.ok) throw new Error("encerrar recusado");
    await repo.gravar(encerrado.estado, fim.estado, fim.eventos, Date.now());
    let inexistente = gerarCodigo(aleatorioSeguro);
    while ([existente, apagado, encerrado].some((j) => j.codigo === inexistente))
      inexistente = gerarCodigo(aleatorioSeguro);

    const casos: [string, string, Record<string, unknown>][] = [
      ["inexistente", inexistente, olaMesa()],
      ["malformado", "K7M4", olaJogador(novoSegredo())],
      ["apagado", apagado.codigo, olaMesa()],
      ["encerrado sem participação", encerrado.codigo, olaJogador(novoSegredo())],
      ["segredo de telão errado", existente.codigo, olaTelao(novoSegredo())],
      ["JWT de outra conta como organizador", existente.codigo, olaMesa(outro.jwt)],
    ];
    for (const [caso, codigo, ola] of casos) {
      const c = abrir(s, codigo, ola);
      expect({ caso, codigo: await c.fechou }).toEqual({ caso, codigo: 4404 });
      expect({ caso, recebidas: c.recebidas }).toEqual({ caso, recebidas: [] });
    }
  });

  it("quem participou, saiu e pediu de novo vê o fim do jogo encerrado", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const token = novoSegredo();
    const jogador = abrir(s, codigo, olaJogador(token));
    await retrato(jogador, "entrar");
    jogador.mandar(pedir("Ana"));
    const pedido = await retrato(mesa, "jogo", (r) => r.pedidos.length === 1);
    mesa.mandar({ tipo: "aceitar", participacaoId: pedido.pedidos[0]?.participacaoId });
    await retrato(jogador, "jogo");
    jogador.mandar({ tipo: "sair" });
    await retrato(jogador, "fora");
    jogador.mandar(pedir("Ana"));
    await retrato(jogador, "aguardando");
    jogador.fechar();
    mesa.mandar({ tipo: "encerrar" });
    await retrato(mesa, "fim");

    const volta = abrir(s, codigo, olaJogador(token));
    const r = await retrato(volta, "fim");
    expect(r.nomeJogo).toBe("Natal 2026");
    // quem nunca participou não vê
    expect(await abrir(s, codigo, olaJogador(novoSegredo())).fechou).toBe(4404);
  });

  it("código em minúsculas é normalizado", async () => {
    const s = await subir();
    await novoJogo({ codigo: "K7M4Q" });
    const mesa = abrir(s, " k7m4q", olaMesa());
    const r = await retrato(mesa, "jogo");
    expect(r.codigo).toBe("K7M4Q");
  });

  it("quadros durante o aperto de mão não quebram o 4404 sem mensagem", async () => {
    // o obter atrasado garante que os 60 quadros chegam com o aperto de mão no meio
    const s = await subir({ tempos: CURTOS, atrasoObterMs: 300 });
    const c = abrir(s, gerarCodigo(aleatorioSeguro), null);
    await c.aberto;
    c.mandar(olaMesa());
    for (let i = 0; i < 60; i += 1) c.mandar({ tipo: "jogar" });
    expect(await c.fechou).toBe(4404);
    expect(c.recebidas).toEqual([]);
  });

  it("limite de naoExiste devolve 4429 para qualquer código", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const existente = await novoJogo();
    for (let i = 0; i < LIMITES_PADRAO.naoExiste.capacidade; i += 1) {
      const codigo = i % 2 === 0 ? gerarCodigo(aleatorioSeguro) : "xx";
      expect(await abrir(s, codigo, olaMesa()).fechou).toBe(4404);
    }
    const inexistente = abrir(s, gerarCodigo(aleatorioSeguro), olaMesa());
    const segredoErrado = abrir(s, existente.codigo, olaTelao(novoSegredo()));
    // Ruling 10: sem oráculo, nem o código que existe com credencial válida entra
    const jogadorValido = abrir(s, existente.codigo, olaJogador(novoSegredo()));
    const mesaValida = abrir(s, existente.codigo, olaMesa());
    for (const c of [inexistente, segredoErrado, jogadorValido, mesaValida]) {
      expect(await c.fechou).toBe(4429);
      expect(c.recebidas).toHaveLength(1);
      expect(c.recebidas[0]).toMatchObject({ tipo: "erro", erro: "limite" });
      const m = c.recebidas[0];
      expect(m?.tipo === "erro" && m.esperarMs !== undefined && m.esperarMs > 0).toBe(true);
    }
  });
});

/** Gasta, com códigos inexistentes, as fichas do `naoExiste` até sobrarem `sobra`. */
async function gastarFichas(s: ServidorTeste, sobra: number) {
  for (let i = 0; i < LIMITES_PADRAO.naoExiste.capacidade - sobra; i += 1)
    expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa()).fechou).toBe(4404);
}

/** `retrato` se o socket recebeu um; senão o código de fechamento. */
function desfecho(c: ClienteTeste): Promise<number | "retrato"> {
  return Promise.race([c.fechou, c.proximo("retrato", 10_000).then(() => "retrato" as const)]);
}

describe("ficha do naoExiste reservada (Ruling 12)", () => {
  it("apertos em paralelo não passam de quantas fichas há", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const existente = await novoJogo();
    await gastarFichas(s, 1);
    const sockets = Array.from({ length: 10 }, () => abrir(s, gerarCodigo(aleatorioSeguro), null));
    const doExistente = abrir(s, existente.codigo, null);
    sockets.splice(5, 0, doExistente);
    await Promise.all(sockets.map((c) => c.aberto));
    for (const c of sockets) c.mandar(c === doExistente ? olaJogador(novoSegredo()) : olaMesa());

    const desfechos = await Promise.all(sockets.map(desfecho));
    const passaram = desfechos.filter((d) => d !== 4429);
    expect(passaram.length).toBeLessThanOrEqual(1);
    for (const [i, c] of sockets.entries())
      if (desfechos[i] === 4429) {
        expect(c.recebidas).toHaveLength(1);
        expect(c.recebidas[0]).toMatchObject({ tipo: "erro", erro: "limite" });
      }
    const doExistenteDesfecho = desfechos[5];
    if (doExistenteDesfecho === 4429)
      expect(doExistente.recebidas.some((m) => m.tipo === "retrato")).toBe(false);
  });

  it("entrada que dá certo devolve a ficha", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const existente = await novoJogo();
    await gastarFichas(s, 1);
    for (let i = 0; i < 3; i += 1) {
      const c = abrir(s, existente.codigo, olaJogador(novoSegredo()));
      await retrato(c, "entrar");
      c.fechar();
    }
    // a última ficha segue lá: um naoExiste ainda passa, o seguinte já não
    expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa()).fechou).toBe(4404);
    expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa()).fechou).toBe(4429);
  });
});

describe("papéis", () => {
  it("jogador pede entrada e a mesa aceita", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    const inicial = await retrato(mesa, "jogo");
    expect(inicial.publico).toBe("organizador");
    const jogador = abrir(s, codigo, olaJogador(novoSegredo()));
    expect((await retrato(jogador, "entrar")).codigo).toBe(codigo);

    jogador.mandar(pedir("Ana"));
    const aguardando = await retrato(jogador, "aguardando");
    expect(aguardando.nome).toBe("Ana");
    const comPedido = await retrato(mesa, "jogo", (r) => r.pedidos.length === 1);
    const id = comPedido.pedidos[0]?.participacaoId ?? "";

    mesa.mandar({ tipo: "aceitar", participacaoId: id });
    const doJogador = await retrato(jogador, "jogo");
    expect(doJogador).toMatchObject({ publico: "jogador", eu: id });
    const daMesa = await retrato(mesa, "jogo", (r) => r.jogadores.length === 1);
    expect(daMesa.pedidos).toEqual([]);
    expect(daMesa.jogadores[0]).toMatchObject({
      participacaoId: id,
      nome: "Ana",
      presenca: "online",
    });
    expect(doJogador.jogadores).toEqual([expect.objectContaining({ participacaoId: id })]);
  });

  it("celular com JWT do dono entra direto; com JWT de outro faz pedido", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const doDono = abrir(s, codigo, olaJogador(novoSegredo(), dono.jwt));
    await retrato(doDono, "entrar");
    doDono.mandar(pedir("Dono"));
    expect(await retrato(doDono, "jogo")).toMatchObject({ publico: "jogador" });

    const deOutro = abrir(s, codigo, olaJogador(novoSegredo(), outro.jwt));
    await retrato(deOutro, "entrar");
    deOutro.mandar(pedir("Outro"));
    expect((await retrato(deOutro, "aguardando")).nome).toBe("Outro");
  });

  it("telão com segredo certo vê e não comanda", async () => {
    const s = await subir();
    const { codigo, segredoTelao } = await novoJogo();
    const telao = abrir(s, codigo, olaTelao(segredoTelao));
    expect(await retrato(telao, "jogo")).toMatchObject({ publico: "telao", eu: null });
    telao.mandar({ tipo: "jogar" });
    expect(await telao.proximo("recusa")).toEqual({
      tipo: "recusa",
      recusa: { codigo: "semPermissao" },
    });
  });
});

describe("quadros", () => {
  it("quadro acima de 16 KB fecha o socket", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    mesa.mandar({ tipo: "renomearJogo", nome: "x".repeat(16_400) });
    expect(await mesa.fechou).toBe(1009);
  });

  it("mensagem inválida devolve erro e não fecha", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    for (const ruim of ["{nao é json", { tipo: "inventado" }, { tipo: "jogar", sorteio: 0.1 }]) {
      mesa.mandar(ruim);
      expect(await mesa.proximo("erro")).toEqual({ tipo: "erro", erro: "mensagemInvalida" });
    }
    mesa.mandar({ tipo: "renomearJogo", nome: "Ceia" });
    expect((await retrato(mesa, "jogo", (r) => r.nomeJogo === "Ceia")).nomeJogo).toBe("Ceia");
  });

  it("limite por socket", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    const { codigo, segredoTelao } = await novoJogo();
    const telao = abrir(s, codigo, olaTelao(segredoTelao));
    await retrato(telao, "jogo");
    for (let i = 0; i < 60; i += 1) telao.mandar({ tipo: "jogar" });
    const erro = await telao.proximo("erro");
    expect(erro).toMatchObject({ tipo: "erro", erro: "limite" });
    expect(await telao.fechou).toBe(4429);
  });

  it("handler que lança não derruba o servidor", async () => {
    const s = await subir({
      tempos: CURTOS,
      aleatorio: () => {
        throw new Error("sorteio quebrado");
      },
    });
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    mesa.mandar({ tipo: "jogar" });
    expect(await mesa.proximo("erro")).toEqual({ tipo: "erro", erro: "interno" });
    expect(s.linhasDoLog.some((l) => l.includes("sorteio quebrado"))).toBe(true);
    const saude = await fetch(`${s.url}/saude`);
    expect(await saude.json()).toEqual({ ok: true });
    // o socket segue vivo
    mesa.mandar({ tipo: "renomearJogo", nome: "Ceia" });
    await retrato(mesa, "jogo", (r) => r.nomeJogo === "Ceia");
  });

  it("JWT da mesa vencido fecha 4401, com ou sem o código existir (Ruling 16)", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const vencido = await jwtVencido(dono.id);
    // a assinatura é a verdadeira: o mesmo token com validade passaria
    let inexistente = gerarCodigo(aleatorioSeguro);
    while (inexistente === codigo) inexistente = gerarCodigo(aleatorioSeguro);
    const casos: [string, string, string][] = [
      ["vencido, código existe", codigo, vencido],
      ["vencido, código não existe", inexistente, vencido],
      ["lixo, código existe", codigo, "lixo"],
      ["lixo, código não existe", inexistente, "lixo"],
    ];
    for (const [caso, cod, jwt] of casos) {
      const c = abrir(s, cod, olaMesa(jwt));
      expect({ caso, codigo: await c.fechou }).toEqual({ caso, codigo: 4401 });
      expect({ caso, recebidas: c.recebidas }).toEqual({
        caso,
        recebidas: [{ tipo: "erro", erro: "naoAutenticado" }],
      });
    }
    // o celular com JWT vencido entra como jogador comum, sem a marca de organizador
    const celular = abrir(s, codigo, olaJogador(novoSegredo(), vencido));
    await retrato(celular, "entrar");
    celular.mandar(pedir("Vencido"));
    expect((await retrato(celular, "aguardando")).nome).toBe("Vencido");
  });

  it("JWKS fora do ar no ola da mesa devolve bancoIndisponivel e 4503", async () => {
    const s = await subir({
      tempos: CURTOS,
      verificarJwt: criarVerificadorJwt("http://127.0.0.1:1"),
    });
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    expect(await mesa.fechou).toBe(4503);
    expect(mesa.recebidas).toEqual([{ tipo: "erro", erro: "bancoIndisponivel" }]);
    // o celular com JWT segue entrando, só sem a marca de organizador
    const celular = abrir(s, codigo, olaJogador(novoSegredo(), dono.jwt));
    await retrato(celular, "entrar");
    celular.mandar(pedir("Sem JWKS"));
    expect((await retrato(celular, "aguardando")).nome).toBe("Sem JWKS");
  });

  it("JWT recusado devolve a ficha do naoExiste", async () => {
    const s = await subir({ tempos: CURTOS, limites: LIMITES_PADRAO });
    await gastarFichas(s, 1);
    for (let i = 0; i < 3; i += 1)
      expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa("lixo")).fechou).toBe(4401);
    expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa()).fechou).toBe(4404);
    expect(await abrir(s, gerarCodigo(aleatorioSeguro), olaMesa()).fechou).toBe(4429);
  });

  it("banco fora no ola devolve bancoIndisponivel e 4503", async () => {
    const s = await subir({
      tempos: CURTOS,
      urlBanco: "postgres://postgres:postgres@127.0.0.1:1/postgres",
    });
    const mesa = abrir(s, "K7M4Q", olaMesa());
    expect(await mesa.fechou).toBe(4503);
    expect(mesa.recebidas).toEqual([{ tipo: "erro", erro: "bancoIndisponivel" }]);
  });
});

describe("fechamento do servidor", () => {
  it("fechar em ordem grava o desconectou de quem estava online", async () => {
    // fora do `servidores`: o próprio teste fecha
    const s = await subirServidor({ tempos: CURTOS });
    const { codigo } = await novoJogo();
    const mesa = conectar(s.urlWs, codigo, olaMesa());
    clientes.push(mesa);
    await retrato(mesa, "jogo");
    const { id } = await jogadorAceito(s, codigo, mesa, "Ana");
    // a entrada já gravada: com as filas vazias, o `aguardarFilas` resolve na hora
    await expect
      .poll(async () => (await sql`select 1 from sessoes where participacao = ${id}`).length)
      .toBe(1);
    await new Promise((ok) => setTimeout(ok, 200));
    await s.fechar();
    const ultima = await sql<{ para: string }[]>`
      select para from presenca where participacao = ${id} order by em desc, id desc limit 1`;
    expect(ultima.map((l) => l.para)).toEqual(["offline"]);
  });
});

describe("ping imediato", () => {
  it("abas novas verificam os antigos, cada verificação com o próprio prazo", async () => {
    // batida longa: só o ping imediato do `verificar` pode derrubar o zumbi
    const s = await subir({ tempos: { prazoOlaMs: 5000, batidaMs: 60_000 } });
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const { jogador: vivo, id, token } = await jogadorAceito(s, codigo, mesa, "Ana");
    const zumbi = abrir(s, codigo, olaJogador(token));
    await retrato(zumbi, "jogo", (r) => r.eu === id);
    zumbi.pararDeResponderPing();

    const inicio = Date.now();
    // duas abas ao mesmo tempo: cada antigo recebe dois `verificar` simultâneos
    const novas = [abrir(s, codigo, olaJogador(token)), abrir(s, codigo, olaJogador(token))];
    for (const nova of novas) await retrato(nova, "jogo", (r) => r.eu === id);
    expect(await zumbi.fechou).toBe(1006);
    // prazo do ping imediato (PRAZO_PING_IMEDIATO_MS = 2000)
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(1900);
    expect(Date.now() - inicio).toBeLessThan(3500);
    // o vivo respondeu e segue aberto; a presença nunca piscou
    vivo.mandar({ tipo: "renomear", nome: "Ana Maria", avatar: AVATAR });
    await retrato(vivo, "jogo", (r) => r.jogadores[0]?.nome === "Ana Maria");
    const presencas = mesa.recebidas.flatMap((m) =>
      m.tipo === "retrato" && m.retrato.tipo === "jogo"
        ? m.retrato.jogadores.map((j) => j.presenca)
        : [],
    );
    expect(presencas).not.toContain("offline");
  });
});

describe("várias abas e limite de pedirEntrada", () => {
  it("3 abas da mesma identidade: a queda de duas não derruba a presença; a terceira derruba", async () => {
    const s = await subir();
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const { jogador: primeira, id, token } = await jogadorAceito(s, codigo, mesa, "Ana");
    const segunda = abrir(s, codigo, olaJogador(token));
    await retrato(segunda, "jogo", (r) => r.eu === id);
    const terceira = abrir(s, codigo, olaJogador(token));
    await retrato(terceira, "jogo", (r) => r.eu === id);

    primeira.fechar();
    segunda.fechar();
    // o servidor precisa ter visto as duas quedas antes da barreira
    await new Promise((ok) => setTimeout(ok, 300));
    // barreira: o retrato do nome novo chega à mesa depois do que as quedas tiverem gerado
    terceira.mandar({ tipo: "renomear", nome: "Ana Maria", avatar: AVATAR });
    const comDuasFora = await retrato(mesa, "jogo", (r) => r.jogadores[0]?.nome === "Ana Maria");
    expect(comDuasFora.jogadores[0]?.presenca).toBe("online");
    const presencas = mesa.recebidas.flatMap((m) =>
      m.tipo === "retrato" && m.retrato.tipo === "jogo"
        ? m.retrato.jogadores.map((j) => j.presenca)
        : [],
    );
    expect(presencas).not.toContain("offline");

    terceira.fechar();
    const semNenhuma = await retrato(
      mesa,
      "jogo",
      (r) => r.jogadores.find((j) => j.participacaoId === id)?.presenca === "offline",
    );
    expect(semNenhuma.jogadores).toHaveLength(1);
  });

  it("limite de pedirEntrada por IP e código recusa acima da rajada", async () => {
    const s = await subir({
      tempos: CURTOS,
      limites: { ...LIMITES_ALTOS, pedirEntrada: { capacidade: 3, porMinuto: 1 } },
    });
    const { codigo } = await novoJogo();
    const outroJogo = await novoJogo();
    /** Um celular novo, já na tela de entrar. */
    const celular = async (cod: string) => {
      const c = abrir(s, cod, olaJogador(novoSegredo()));
      await retrato(c, "entrar");
      return c;
    };

    for (const nome of ["Ana", "Bia", "Caio"]) {
      const c = await celular(codigo);
      c.mandar(pedir(nome));
      expect((await retrato(c, "aguardando")).nome).toBe(nome);
    }
    const quarto = await celular(codigo);
    quarto.mandar(pedir("Duda"));
    const erro = await quarto.proximo("erro");
    expect(erro).toMatchObject({ tipo: "erro", erro: "limite" });
    expect(erro.esperarMs).toBeGreaterThan(0);

    // o balde é por código: noutro jogo o mesmo IP ainda passa
    const noOutro = await celular(outroJogo.codigo);
    noOutro.mandar(pedir("Duda"));
    expect((await retrato(noOutro, "aguardando")).nome).toBe("Duda");
  });
});

describe("batimento (tempos reais)", () => {
  it("batida chega a cada 2,5 s", async () => {
    const s = await subir({});
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const inicio = Date.now();
    for (let i = 0; i < 3; i += 1) await mesa.proximo("batida", 8000);
    expect(Date.now() - inicio).toBeLessThanOrEqual(8000);
  });

  it("zumbi vira offline em até 5 s", async () => {
    const s = await subir({});
    const { codigo } = await novoJogo();
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const { jogador, id } = await jogadorAceito(s, codigo, mesa, "Ana");
    jogador.pararDeResponderPing();
    const inicio = Date.now();
    await retrato(
      mesa,
      "jogo",
      (r) => r.jogadores.find((j) => j.participacaoId === id)?.presenca === "offline",
      6000,
    );
    expect(Date.now() - inicio).toBeLessThanOrEqual(5500);
  });

  it("queda nos últimos segundos da folga é cortada", async () => {
    // Risco aceito (spec §6.4): o prazo da rodada é fixo, e a queda leva 2,5 a 5 s para ser
    // percebida. Quem cai a 2 s do prazo ainda está online quando o tique vence.
    const s = await subir({});
    const config = { amareloMinMs: 1000, amareloMaxMs: 1000, limiteVerdeMs: 3000 };
    const { codigo } = await novoJogo({ config });
    const prazoMs = 1000 + 3000 + CONFIG_JOGO_PADRAO.folgaRodadaMs;
    const mesa = abrir(s, codigo, olaMesa());
    await retrato(mesa, "jogo");
    const a = await jogadorAceito(s, codigo, mesa, "Ana");
    const b = await jogadorAceito(s, codigo, mesa, "Bia");
    mesa.mandar({ tipo: "escalar", participacaoIds: [a.id, b.id] });
    await retrato(mesa, "jogo", (r) => r.escalacao.length === 2);
    mesa.mandar({ tipo: "jogar" });
    await retrato(mesa, "jogo", (r) => r.rodada?.estado === "emAndamento");
    const inicio = Date.now();

    await new Promise((ok) => setTimeout(ok, prazoMs - 2000));
    b.jogador.pararDeResponderPing();
    const fim = await retrato(
      mesa,
      "jogo",
      (r) => r.rodada?.respondeu.includes(b.id) === true,
      prazoMs,
    );
    expect(fim.rodada?.respostas[b.id]).toEqual({ tipo: "naoApertou" });
    expect(Date.now() - inicio).toBeLessThan(prazoMs + 1000);
  });
});
