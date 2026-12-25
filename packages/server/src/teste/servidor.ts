import type { Sql } from "postgres";
import { aleatorioSeguro } from "../aleatorio.ts";
import { criarServidor, fecharEmOrdem } from "../app.ts";
import { criarVerificadorJwt } from "../auth.ts";
import type { Dependencias } from "../cerebro/tipos.ts";
import { instalarWebSocket } from "../conexao.ts";
import type { Config } from "../config.ts";
import { criarLimites, type ValoresLimites } from "../limite.ts";
import { criarLog, type Log } from "../log.ts";
import { conectarBanco, criarRepositorioPostgres } from "../persistencia/postgres.ts";
import { criarSalao, OCIOSO_MS, type Salao } from "../salao.ts";
import { ORIGEM_TESTE } from "./cliente-ws.ts";
import { envSupabase } from "./supabase.ts";

const ALTO = { capacidade: 1_000_000, porMinuto: 1_000_000 };
/** Limites que nenhum teste alcança; o teste de limite passa os reais. */
export const LIMITES_ALTOS: ValoresLimites = {
  porSocket: ALTO,
  naoExiste: ALTO,
  pedirEntrada: ALTO,
  http: ALTO,
};

/** `setTimeout` com `unref`: timer de jogo esquecido não segura o processo depois do `fechar`. */
export function agendarReal(fn: () => void, emMs: number): () => void {
  const t = setTimeout(fn, emMs);
  t.unref();
  return () => clearTimeout(t);
}

export type ServidorTeste = {
  url: string;
  urlWs: string;
  sql: Sql;
  linhasDoLog: string[];
  fechar(): Promise<void>;
};

/** Sobe o servidor de verdade (Postgres do Supabase local) numa porta livre. */
export async function subirServidor(
  overrides: {
    urlBanco?: string;
    limites?: ValoresLimites;
    tempos?: { prazoOlaMs: number; batidaMs: number };
    aleatorio?: () => number;
    log?: Log;
    /** Atrasa cada `salao.obter` do WebSocket, para o teste pegar o aperto de mão no meio. */
    atrasoObterMs?: number;
  } = {},
): Promise<ServidorTeste> {
  const env = envSupabase();
  const linhasDoLog: string[] = [];
  const log = overrides.log ?? criarLog((linha) => linhasDoLog.push(linha));
  const config: Config = {
    porta: 0,
    urlBanco: overrides.urlBanco ?? env.urlBanco,
    urlSupabase: env.urlSupabase,
    origens: [ORIGEM_TESTE],
    cabecalhoIp: null,
    saltosProxy: 1,
    urlWeb: ORIGEM_TESTE,
    prepararConsultas: true,
  };
  const deps: Dependencias = {
    agora: Date.now,
    sorteio: overrides.aleatorio ?? aleatorioSeguro,
    novoId: () => crypto.randomUUID(),
    agendar: agendarReal,
    log,
  };
  const sql = conectarBanco(config);
  const salao = criarSalao({
    repositorio: criarRepositorioPostgres(sql),
    deps,
    ociosoMs: OCIOSO_MS,
  });
  const atraso = overrides.atrasoObterMs;
  const salaoDoWs: Salao =
    atraso === undefined
      ? salao
      : {
          ...salao,
          obter: async (codigo) => {
            await new Promise((ok) => setTimeout(ok, atraso));
            return salao.obter(codigo);
          },
        };
  const ws = instalarWebSocket({
    salao: salaoDoWs,
    verificarJwt: criarVerificadorJwt(config.urlSupabase),
    limites: criarLimites(deps.agora, overrides.limites ?? LIMITES_ALTOS),
    config,
    log,
    deps,
    ...(overrides.tempos && { tempos: overrides.tempos }),
  });
  const { porta, fechar } = await criarServidor({
    config,
    log,
    rotas: ws.rotas,
    wss: ws.wss,
    aoFechar: fecharEmOrdem({ ws, salao, sql }),
  }).iniciar(0);
  return {
    url: `http://127.0.0.1:${porta}`,
    urlWs: `ws://127.0.0.1:${porta}`,
    sql,
    linhasDoLog,
    fechar,
  };
}
