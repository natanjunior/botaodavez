/**
 * O WebSocket com o servidor em memória (sem banco): reinício (T5), prazo do `ola` e compressão
 * (S-04).
 */
import { deflateRawSync } from "node:zlib";
import { NAO_RECONECTA } from "@bdv/domain";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { novoSegredo } from "./aleatorio.ts";
import { LIMITES_PADRAO } from "./limite.ts";
import { criarRepositorioMemoria } from "./persistencia/memoria.ts";
import type { Repositorio } from "./persistencia/repositorio.ts";
import { type ClienteTeste, conectar, ORIGEM_TESTE } from "./teste/cliente-ws.ts";
import { subirServidorMemoria } from "./teste/servidorMemoria.ts";

const JWT = "jwt-do-teste";
const OLA_MESA = { tipo: "ola", papel: "organizador", jwt: JWT };

type Servidor = Awaited<ReturnType<typeof subirServidorMemoria>>;
const abertos: Servidor[] = [];
const clientes: ClienteTeste[] = [];

afterEach(async () => {
  for (const c of clientes.splice(0)) c.fechar();
  for (const s of abertos.splice(0)) await s.fechar().catch(() => {});
});

async function subir(
  p: { porta?: number; repositorio?: Repositorio; prazoOlaMs?: number } = {},
): Promise<Servidor> {
  const s = await subirServidorMemoria({
    porta: p.porta ?? 0,
    limites: LIMITES_PADRAO,
    origens: [ORIGEM_TESTE],
    urlWeb: ORIGEM_TESTE,
    jwtValido: JWT,
    organizadorId: "organizador-do-teste",
    ...(p.repositorio && { repositorio: p.repositorio }),
    ...(p.prazoOlaMs !== undefined && { tempos: { prazoOlaMs: p.prazoOlaMs, batidaMs: 2500 } }),
  });
  abertos.push(s);
  return s;
}

async function novoJogo(s: Servidor): Promise<string> {
  const r = await fetch(`${s.url}/api/jogos`, {
    method: "POST",
    headers: { origin: ORIGEM_TESTE, authorization: `Bearer ${JWT}` },
  });
  expect(r.status).toBe(201);
  return ((await r.json()) as { codigo: string }).codigo;
}

function abrir(s: Servidor, codigo: string, ola: Record<string, unknown> | null): ClienteTeste {
  const c = conectar(s.urlWs, codigo, ola);
  clientes.push(c);
  return c;
}

/** Status HTTP de um upgrade recusado, ou 101 se abriu. */
function statusDoUpgrade(s: Servidor, codigo: string): Promise<number> {
  return new Promise((resolver) => {
    const ws = new WebSocket(`${s.urlWs}/ws/${codigo}`, { origin: ORIGEM_TESTE });
    ws.on("unexpected-response", (_req, res) => {
      resolver(res.statusCode ?? 0);
      ws.terminate();
    });
    ws.on("open", () => {
      resolver(101);
      ws.terminate();
    });
    ws.on("error", () => {});
  });
}

describe("reinício (T5)", () => {
  it("depois do encerrar, um upgrade novo recebe 503 e não chega ao 101", async () => {
    const s = await subir();
    const codigo = await novoJogo(s);
    expect(await statusDoUpgrade(s, codigo)).toBe(101);
    await s.encerrarWebSocket();
    expect(await statusDoUpgrade(s, codigo)).toBe(503);
  });

  it("CEN-67 · servidor encerrado e servidor novo na mesma porta: o cliente-ws reconecta sozinho", async () => {
    const repositorio = criarRepositorioMemoria();
    const primeiro = await subir({ repositorio });
    const codigo = await novoJogo(primeiro);
    const mesa = abrir(primeiro, codigo, OLA_MESA);
    expect((await mesa.proximo("retrato")).retrato.tipo).toBe("jogo");

    const fechamentos: number[] = [];
    const fechouPrimeiro = mesa.fechou;
    await primeiro.fechar();
    abertos.splice(abertos.indexOf(primeiro), 1);
    fechamentos.push(await fechouPrimeiro);
    expect(fechamentos[0]).toBe(1012);

    // o recuo do partysocket, escrito aqui: tenta a cada 200 ms até 5 s
    const prazo = Date.now() + 5000;
    const voltou = (async () => {
      for (;;) {
        if (Date.now() > prazo) throw new Error(`Não voltou em 5 s (${fechamentos.join(", ")})`);
        const c = abrir(primeiro, codigo, OLA_MESA);
        const resultado = await Promise.race([
          c.proximo("retrato", 5000).then((m) => m.retrato.tipo),
          c.fechou.then((codigoWs) => codigoWs),
        ]).catch(() => null);
        if (typeof resultado === "string") return resultado;
        if (typeof resultado === "number") {
          fechamentos.push(resultado);
          if (NAO_RECONECTA.includes(resultado)) throw new Error(`Fechou com ${resultado}`);
        }
        await new Promise((ok) => setTimeout(ok, 200));
      }
    })();
    await new Promise((ok) => setTimeout(ok, 300));
    await subir({ porta: primeiro.porta, repositorio });
    expect(await voltou).toBe("jogo");
    expect(fechamentos.filter((f) => NAO_RECONECTA.includes(f))).toEqual([]);
  }, 10_000);
});

describe("aperto de mão", () => {
  it("ola atrasado fecha com 4408", async () => {
    const s = await subir({ prazoOlaMs: 200 });
    const codigo = await novoJogo(s);
    expect(await abrir(s, codigo, null).fechou).toBe(4408);
  });

  it("ola malformado fecha com 4400", async () => {
    const s = await subir();
    const codigo = await novoJogo(s);
    expect(await abrir(s, codigo, { tipo: "ola", papel: "rei" }).fechou).toBe(4400);
  });
});

describe("compressão (S-04)", () => {
  it("perMessageDeflate é negociado e o retrato de 30 jogadores comprimido tem menos da metade do cru", async () => {
    const s = await subir();
    const codigo = await novoJogo(s);
    await Promise.all(
      Array.from({ length: 30 }, async (_, i) => {
        const c = abrir(s, codigo, { tipo: "ola", papel: "jogador", token: novoSegredo() });
        await c.proximo("retrato");
        c.mandar({
          tipo: "pedirEntrada",
          nome: `Jogador ${i}`,
          avatar: { estilo: "fun-emoji", semente: `j${i}` },
        });
      }),
    );
    // espera os 30 pedidos chegarem à mesa
    const espia = abrir(s, codigo, OLA_MESA);
    for (;;) {
      const m = await espia.proximo("retrato");
      if (m.retrato.tipo === "jogo" && m.retrato.pedidos.length === 30) break;
    }

    const ws = new WebSocket(`${s.urlWs}/ws/${codigo}`, { origin: ORIGEM_TESTE });
    ws.on("error", () => {});
    await new Promise<void>((ok) => ws.on("open", () => ok()));
    expect(ws.extensions).toContain("permessage-deflate");
    const socket = (ws as unknown as { _socket: { bytesRead: number } })._socket;
    const antes = socket.bytesRead;
    const cru = await new Promise<string>((ok) => {
      ws.once("message", (dado) => ok(dado.toString()));
      ws.send(JSON.stringify(OLA_MESA));
    });
    const recebidos = socket.bytesRead - antes;
    ws.terminate();
    expect(JSON.parse(cru).retrato.pedidos).toHaveLength(30);
    const tamanhoCru = Buffer.byteLength(cru);
    expect(recebidos).toBeLessThan(tamanhoCru / 2);
    // o que o deflate faria sozinho, para o número não ser sorte
    expect(deflateRawSync(cru).length).toBeLessThan(tamanhoCru / 2);
  }, 15_000);
});
