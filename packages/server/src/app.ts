import { serve, type WebSocketServerLike } from "@hono/node-server";
import { Hono } from "hono";
import type { Sql } from "postgres";
import type { WebSocketServer } from "ws";
import type { AmbienteApi } from "./api.ts";
import type { Config } from "./config.ts";
import type { Log } from "./log.ts";
import type { Salao } from "./salao.ts";

/** Tempo máximo para as filas gravarem o que falta ao fechar. */
const ESPERA_FILAS_AO_FECHAR_MS = 5000;

/**
 * O `aoFechar` do servidor, na ordem: o `close` do HTTP já parou de aceitar conexões; derruba os
 * sockets e espera o `close` de cada um (o `desconectou` entra nas filas), espera as filas, para
 * os timers do salão e fecha o banco. O `close` termina depois.
 */
export function fecharEmOrdem(p: {
  ws: { encerrar(): Promise<void> };
  salao: Pick<Salao, "aguardarFilas" | "parar">;
  sql: Pick<Sql, "end">;
}): () => Promise<void> {
  return async () => {
    await p.ws.encerrar();
    await p.salao.aguardarFilas(ESPERA_FILAS_AO_FECHAR_MS);
    p.salao.parar();
    await p.sql.end({ timeout: 5 });
  };
}

export function criarServidor(p: {
  config: Config;
  log: Log;
  rotas?: (app: Hono) => void;
  /** A API dos jogos (`criarApi`), montada em `/api`. */
  api?: Hono<AmbienteApi>;
  wss?: WebSocketServer;
  aoFechar?: () => Promise<void>;
}): { app: Hono; iniciar(porta?: number): Promise<{ porta: number; fechar(): Promise<void> }> } {
  const app = new Hono();
  app.onError((erro, c) => {
    p.log.erro("erroHttp", { mensagem: String(erro) });
    return c.json({ erro: "interno" }, 500);
  });
  app.get("/saude", (c) => c.json({ ok: true }));
  p.rotas?.(app);
  if (p.api) app.route("/api", p.api);

  // o tipo do ws declara noServer como `boolean | undefined`, o que o exactOptionalPropertyTypes recusa
  const websocket = p.wss && { server: p.wss as WebSocketServerLike };

  const iniciar = (porta = p.config.porta) =>
    new Promise<{ porta: number; fechar(): Promise<void> }>((resolve, reject) => {
      const servidor = serve(
        { fetch: app.fetch, port: porta, ...(websocket && { websocket }) },
        (info) => {
          servidor.off("error", reject);
          servidor.on("error", (erro) => p.log.erro("erroServidor", { mensagem: String(erro) }));
          resolve({ porta: info.port, fechar });
        },
      );
      servidor.once("error", reject);

      async function fechar(): Promise<void> {
        const fechado = new Promise<void>((ok, falha) => {
          servidor.close((erro) => (erro ? falha(erro) : ok()));
        });
        // o close só termina quando as conexões acabam: o aoFechar encerra os sockets
        await Promise.all([fechado, p.aoFechar?.()]);
      }
    });

  return { app, iniciar };
}
