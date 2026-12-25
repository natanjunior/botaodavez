import { serve, type WebSocketServerLike } from "@hono/node-server";
import { Hono } from "hono";
import type { WebSocketServer } from "ws";
import type { Config } from "./config.ts";
import type { Log } from "./log.ts";

export function criarServidor(p: {
  config: Config;
  log: Log;
  rotas?: (app: Hono) => void;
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
