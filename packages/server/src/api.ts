/** A API HTTP do organizador: os jogos e o link do telão (spec §6.8, §6.9). */

import {
  type Comando,
  confirmaApagar,
  criarJogo,
  FECHAMENTO,
  gerarCodigo,
  LIMITE_BRUTO_NOME,
  nomePadraoJogo,
  normalizarCodigo,
  type Recusa,
  TAMANHO_MAX_QUADRO,
} from "@bdv/domain";
import { getConnInfo } from "@hono/node-server/conninfo";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { routePath } from "hono/route";
import * as v from "valibot";
import { novoSegredo as novoSegredoPadrao } from "./aleatorio.ts";
import type { VerificarJwt } from "./auth.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import type { Config } from "./config.ts";
import { ipDe, type Limites } from "./limite.ts";
import type { Log } from "./log.ts";
import { BancoIndisponivel, type Repositorio } from "./persistencia/repositorio.ts";
import type { Salao } from "./salao.ts";

/** Quantos códigos o `POST /api/jogos` sorteia antes de desistir com `semCodigo`. */
const TENTATIVAS_CODIGO = 10;

export type AmbienteApi = { Variables: { organizadorId: string } };
type Contexto = Context<AmbienteApi>;
type Reserva = NonNullable<Awaited<ReturnType<Salao["obter"]>>>;

const esquemaRenomear = v.strictObject({
  nome: v.pipe(v.string(), v.maxLength(LIMITE_BRUTO_NOME)),
});
const esquemaApagar = v.strictObject({
  confirmacao: v.pipe(v.string(), v.maxLength(LIMITE_BRUTO_NOME)),
});

/** O corpo lido e validado, ou `null` para JSON quebrado ou fora do schema. */
async function lerCorpo<S extends v.GenericSchema>(
  c: Contexto,
  esquema: S,
): Promise<v.InferOutput<S> | null> {
  let json: unknown;
  try {
    json = await c.req.json();
  } catch {
    return null;
  }
  const lido = v.safeParse(esquema, json);
  return lido.success ? lido.output : null;
}

const corpoInvalido = (c: Contexto) => c.json({ erro: "corpoInvalido" }, 400);
/** A mesma resposta para inexistente, malformado, apagado e de outro organizador. */
const naoExiste = (c: Contexto) => c.json({ erro: "naoExiste" }, 404);

function recusado(c: Contexto, recusa: Recusa) {
  switch (recusa.codigo) {
    case "nomeInvalido":
      return c.json({ erro: "nomeInvalido" }, 422);
    default:
      return c.json({ erro: recusa.codigo }, 409);
  }
}

export function criarApi(p: {
  salao: Salao;
  repositorio: Repositorio;
  verificarJwt: VerificarJwt;
  limites: Limites;
  config: Config;
  log: Log;
  deps: Dependencias;
  aleatorio?: () => number;
  novoSegredo?: () => string;
}): Hono<AmbienteApi> {
  const { salao, repositorio, verificarJwt, limites, config, log, deps } = p;
  const aleatorio = p.aleatorio ?? deps.sorteio;
  const novoSegredo = p.novoSegredo ?? novoSegredoPadrao;
  const linkTelao = (codigo: string, segredo: string) => `${config.urlWeb}/t/${codigo}#${segredo}`;
  /** O link dos celulares vem do mesmo `URL_WEB` do telão (T9): o QR da mesa nunca é o `localhost`. */
  const linkJogadores = (codigo: string) => `${config.urlWeb}/${codigo}`;

  const api = new Hono<AmbienteApi>();

  api.onError((erro, c) => {
    // Só o método e a rota registrada (com `:codigo`, não o código): nada do pedido (cabeçalhos,
    // JWT, corpo) vai para o log.
    const pedido = { metodo: c.req.method, rota: routePath(c) };
    if (erro instanceof BancoIndisponivel) {
      log.aviso("bancoIndisponivel", pedido);
      return c.json({ erro: "bancoIndisponivel" }, 503);
    }
    log.erro("erroApi", {
      ...pedido,
      mensagem: erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro),
    });
    return c.json({ erro: "interno" }, 500);
  });

  // 1. CORS primeiro: os 429 e 413 também saem legíveis, e o OPTIONS responde aqui.
  api.use(
    "*",
    cors({
      origin: config.origens,
      allowMethods: ["GET", "POST", "PATCH", "DELETE"],
      allowHeaders: ["Authorization", "Content-Type"],
      exposeHeaders: ["Retry-After"],
      maxAge: 600,
    }),
  );

  // 2. Limite por IP.
  api.use("*", async (c, next) => {
    const ip = ipDe(
      c.req.raw.headers,
      getConnInfo(c).remote.address,
      config.cabecalhoIp,
      config.saltosProxy,
    );
    if (!limites.http(ip)) {
      const segundos = Math.max(1, Math.ceil(limites.esperaMs(`http:${ip}`) / 1000));
      c.header("Retry-After", String(segundos));
      return c.json({ erro: "limite" }, 429);
    }
    await next();
  });

  // 3. Corpo de no máximo 16 KB.
  api.use(
    "*",
    bodyLimit({
      maxSize: TAMANHO_MAX_QUADRO,
      onError: (c) => c.json({ erro: "corpoGrande" }, 413),
    }),
  );

  // 4. JWT do organizador. O JWKS fora do ar é 503: o token pode estar certo.
  api.use("*", async (c, next) => {
    const cabecalho = c.req.header("authorization") ?? "";
    const jwt = /^Bearer\s+(\S+)\s*$/i.exec(cabecalho)?.[1];
    const resultado = jwt === undefined ? null : await verificarJwt(jwt);
    if (resultado?.ok !== true) {
      if (resultado?.motivo === "indisponivel") return c.json({ erro: "bancoIndisponivel" }, 503);
      return c.json({ erro: "naoAutenticado" }, 401);
    }
    c.set("organizadorId", resultado.sub);
    await next();
  });

  /**
   * 5. O jogo da URL, só se for do organizador e não estiver apagado. A reserva do salão é
   * liberada no fim, aconteça o que acontecer.
   */
  async function comJogo(
    c: Contexto,
    fn: (jogo: Reserva, codigo: string) => Promise<Response> | Response,
  ): Promise<Response> {
    const codigo = normalizarCodigo(c.req.param("codigo") ?? "");
    if (codigo === null) return naoExiste(c);
    const jogo = await salao.obter(codigo);
    if (jogo === null) return naoExiste(c);
    try {
      // O jogo de outro organizador chega a ser carregado na memória, e a demora pode diferir da
      // de um código inexistente. Aceito: a existência do código já é observável pelo WebSocket.
      if (jogo.organizadorId !== c.get("organizadorId")) return naoExiste(c);
      return await fn(jogo, codigo);
    } finally {
      jogo.liberar();
    }
  }

  /** Comando da mesa pelo cérebro; o `daMesa` que lança cai no `onError` (500). */
  function comandar(c: Contexto, jogo: Reserva, comando: Comando) {
    const saida = jogo.cerebro.daMesa(comando);
    return saida.ok ? null : recusado(c, saida.recusa);
  }

  api.post("/jogos", async (c) => {
    const organizadorId = c.get("organizadorId");
    const agora = deps.agora();
    const nome = nomePadraoJogo(agora);
    for (let i = 0; i < TENTATIVAS_CODIGO; i += 1) {
      const codigo = gerarCodigo(aleatorio);
      const segredoTelao = novoSegredo();
      const estado = criarJogo({ codigo, nome });
      const criado = await repositorio.criarJogo({ estado, organizadorId, segredoTelao, agora });
      if (criado === "ok") {
        // devolve o segredo do telão: nada de cache no caminho
        c.header("Cache-Control", "no-store");
        return c.json({ codigo, nome, linkTelao: linkTelao(codigo, segredoTelao) }, 201);
      }
    }
    log.aviso("semCodigo", { tentativas: TENTATIVAS_CODIGO });
    return c.json({ erro: "semCodigo" }, 503);
  });

  api.get("/jogos", async (c) => c.json(await repositorio.listarJogos(c.get("organizadorId"))));

  api.patch("/jogos/:codigo", async (c) => {
    const corpo = await lerCorpo(c, esquemaRenomear);
    if (corpo === null) return corpoInvalido(c);
    return comJogo(c, (jogo) => {
      const recusa = comandar(c, jogo, { tipo: "renomearJogo", nome: corpo.nome });
      return recusa ?? c.json({ nome: jogo.cerebro.estado().nome });
    });
  });

  api.post("/jogos/:codigo/encerrar", (c) =>
    comJogo(c, (jogo) => comandar(c, jogo, { tipo: "encerrar" }) ?? c.json({ ok: true })),
  );

  api.delete("/jogos/:codigo", async (c) => {
    const corpo = await lerCorpo(c, esquemaApagar);
    if (corpo === null) return corpoInvalido(c);
    return comJogo(c, async (jogo, codigo) => {
      const { nome } = jogo.cerebro.estado();
      if (!confirmaApagar({ codigo, nome }, corpo.confirmacao))
        return c.json({ erro: "confirmacao" }, 422);
      // A rodada em andamento fica gravada parada antes do jogo sumir (S-11).
      await salao.pararRodada(codigo);
      await repositorio.marcarApagado(codigo, deps.agora());
      salao.vivo(codigo)?.fecharTodos(FECHAMENTO.apagado);
      salao.esquecer(codigo);
      return c.body(null, 204);
    });
  });

  api.get("/jogos/:codigo/telao", (c) =>
    comJogo(c, (jogo, codigo) => {
      // devolve o segredo: nada de cache no caminho
      c.header("Cache-Control", "no-store");
      return c.json({
        link: linkTelao(codigo, jogo.segredoTelao),
        linkJogadores: linkJogadores(codigo),
      });
    }),
  );

  api.post("/jogos/:codigo/telao", (c) =>
    comJogo(c, async (_jogo, codigo) => {
      const segredo = novoSegredo();
      await repositorio.trocarSegredoTelao(codigo, segredo);
      salao.trocarSegredo(codigo, segredo);
      salao.vivo(codigo)?.fecharTelao(FECHAMENTO.naoExiste);
      c.header("Cache-Control", "no-store");
      return c.json({ link: linkTelao(codigo, segredo), linkJogadores: linkJogadores(codigo) });
    }),
  );

  return api;
}
