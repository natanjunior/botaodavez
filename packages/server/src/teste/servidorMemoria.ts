/**
 * O servidor sem banco: o mesmo WebSocket e a mesma API do `server`, com o repositório em memória
 * e um verificador de JWT que só aceita o `jwtValido`. Serve ao e2e e ao teste de carga.
 */
import { aleatorioSeguro, novoSegredo } from "../aleatorio.ts";
import { criarApi } from "../api.ts";
import { criarServidor } from "../app.ts";
import type { VerificarJwt } from "../auth.ts";
import type { Dependencias } from "../cerebro/tipos.ts";
import { instalarWebSocket } from "../conexao.ts";
import type { Config } from "../config.ts";
import { criarLimites, type ValoresLimites } from "../limite.ts";
import { criarLog, type Log } from "../log.ts";
import { criarRepositorioMemoria } from "../persistencia/memoria.ts";
import type { Repositorio } from "../persistencia/repositorio.ts";
import { relogioMonotonico } from "../relogio.ts";
import { criarSalao, OCIOSO_MS } from "../salao.ts";
import { agendarReal } from "./servidor.ts";

export async function subirServidorMemoria(p: {
  porta: number;
  limites: ValoresLimites;
  origens: string[];
  urlWeb: string;
  jwtValido: string;
  organizadorId: string;
  sorteio?: () => number;
  log?: Log;
  /** O repositório de fora (o "servidor novo" do reinício vê os jogos do antigo); sem ele, um novo. */
  repositorio?: Repositorio;
  tempos?: { prazoOlaMs: number; batidaMs: number };
}): Promise<{
  porta: number;
  url: string;
  urlWs: string;
  fechar(): Promise<void>;
  /** Só o `encerrar` do WebSocket, com o HTTP de pé (o 503 do upgrade). */
  encerrarWebSocket(): Promise<void>;
}> {
  const config: Config = {
    porta: p.porta,
    origens: p.origens,
    urlWeb: p.urlWeb,
    cabecalhoIp: null,
    saltosProxy: 1,
    prepararConsultas: false,
    urlBanco: "",
    urlSupabase: "",
  };
  const log = p.log ?? criarLog(() => {});
  const deps: Dependencias = {
    // monotônico (S-09), como no `principal.ts`
    agora: relogioMonotonico(),
    sorteio: p.sorteio ?? aleatorioSeguro,
    novoId: () => crypto.randomUUID(),
    agendar: agendarReal,
    log,
  };

  const verificarJwt: VerificarJwt = async (jwt) =>
    jwt === p.jwtValido ? { ok: true, sub: p.organizadorId } : { ok: false, motivo: "invalido" };

  const repositorio = p.repositorio ?? criarRepositorioMemoria();
  const salao = criarSalao({ repositorio, deps, ociosoMs: OCIOSO_MS });
  const limites = criarLimites(deps.agora, p.limites);
  const ws = instalarWebSocket({
    salao,
    verificarJwt,
    limites,
    config,
    log,
    deps,
    ...(p.tempos && { tempos: p.tempos }),
  });
  // os códigos são aleatórios mesmo com o sorteio fixo (spec §6.12)
  const api = criarApi({
    salao,
    repositorio,
    verificarJwt,
    limites,
    config,
    log,
    deps,
    aleatorio: aleatorioSeguro,
    novoSegredo,
  });

  const { porta, fechar } = await criarServidor({
    config,
    log,
    rotas: ws.rotas,
    api,
    wss: ws.wss,
    // o `fecharEmOrdem` do `app.ts` fecha o banco, e aqui não há banco
    aoFechar: async () => {
      await ws.encerrar();
      await salao.aguardarFilas(5000);
      salao.parar();
    },
  }).iniciar(config.porta);

  return {
    porta,
    url: `http://127.0.0.1:${porta}`,
    urlWs: `ws://127.0.0.1:${porta}`,
    fechar,
    encerrarWebSocket: () => ws.encerrar(),
  };
}
