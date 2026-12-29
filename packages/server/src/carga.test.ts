/**
 * Meta de 10 (spec E6 §6.10): uma rodada com 20 celulares, com sockets reais, o repositório em
 * memória e os limites de verdade, porque na festa todos saem pelo mesmo IP do Wi-Fi.
 * `BDV_CARGA_JOGADORES` troca o número.
 */
import type { Retrato } from "@bdv/domain";
import { afterEach, describe, expect, it } from "vitest";
import { aleatorioSeguro, novoSegredo } from "./aleatorio.ts";
import { LIMITES_PADRAO } from "./limite.ts";
import { type ClienteTeste, conectar, ORIGEM_TESTE } from "./teste/cliente-ws.ts";
import { subirServidorMemoria } from "./teste/servidorMemoria.ts";

const JOGADORES = Number(process.env.BDV_CARGA_JOGADORES ?? 20);
const JWT = "jwt-da-carga";
/** Folga para o preparo; a meta é conferida à parte, pelo relógio. */
const PRAZO_RETRATO_MS = 10_000;

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const clientes: ClienteTeste[] = [];
let fecharServidor: (() => Promise<void>) | null = null;

afterEach(async () => {
  for (const c of clientes.splice(0)) c.fechar();
  await fecharServidor?.();
  fecharServidor = null;
});

/** Consome retratos até o primeiro do tipo que passe. */
async function retrato<T extends Retrato["tipo"]>(
  c: ClienteTeste,
  tipo: T,
  passa: (r: Extract<Retrato, { tipo: T }>) => boolean = () => true,
): Promise<Extract<Retrato, { tipo: T }>> {
  for (;;) {
    const m = await c.proximo("retrato", PRAZO_RETRATO_MS);
    if (m.retrato.tipo !== tipo) continue;
    const r = m.retrato as Extract<Retrato, { tipo: T }>;
    if (passa(r)) return r;
  }
}

function embaralhar<T>(itens: T[]): T[] {
  const saida = [...itens];
  for (let i = saida.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorioSeguro() * (i + 1));
    [saida[i], saida[j]] = [saida[j] as T, saida[i] as T];
  }
  return saida;
}

/** Os ids de quem tem o tempo à mostra neste retrato. */
function comTempoAVista(r: RetratoJogo): string[] {
  const ordem = r.rodada?.resultado?.ordem ?? [];
  return ordem.flatMap((i) => (i.ms === null ? [] : [i.participacaoId]));
}

describe("carga", () => {
  it(`meta de 10 · com ${JOGADORES} jogadores, o resultado chega a todos em menos de 2 s depois da última resposta`, async () => {
    const servidor = await subirServidorMemoria({
      porta: 0,
      limites: LIMITES_PADRAO,
      origens: [ORIGEM_TESTE],
      urlWeb: ORIGEM_TESTE,
      jwtValido: JWT,
      organizadorId: "organizador-da-carga",
      // o amarelo mais curto: 1500 ms
      sorteio: () => 0,
    });
    fecharServidor = servidor.fechar;

    const criado = await fetch(`${servidor.url}/api/jogos`, {
      method: "POST",
      headers: { origin: ORIGEM_TESTE, authorization: `Bearer ${JWT}` },
    });
    expect(criado.status).toBe(201);
    const { codigo } = (await criado.json()) as { codigo: string };

    const fechamentos: number[] = [];
    const abrir = (ola: Record<string, unknown>) => {
      const c = conectar(servidor.urlWs, codigo, ola);
      clientes.push(c);
      void c.fechou.then((codigoWs) => fechamentos.push(codigoWs));
      return c;
    };

    const mesa = abrir({ tipo: "ola", papel: "organizador", jwt: JWT });
    await retrato(mesa, "jogo");
    const celulares = await Promise.all(
      Array.from({ length: JOGADORES }, async (_, i) => {
        const cliente = abrir({ tipo: "ola", papel: "jogador", token: novoSegredo() });
        await retrato(cliente, "entrar");
        const avatar = { estilo: "fun-emoji", semente: `j${i}` };
        cliente.mandar({ tipo: "pedirEntrada", nome: `Jogador ${i}`, avatar });
        return cliente;
      }),
    );

    const pedidos = await retrato(mesa, "jogo", (r) => r.pedidos.length === JOGADORES);
    for (const { participacaoId } of pedidos.pedidos) {
      mesa.mandar({ tipo: "aceitar", participacaoId });
      await retrato(mesa, "jogo", (r) =>
        r.pedidos.every((p) => p.participacaoId !== participacaoId),
      );
    }
    const jogadores = await Promise.all(
      celulares.map(async (cliente) => {
        const { eu } = await retrato(cliente, "jogo");
        return { cliente, id: eu as string };
      }),
    );
    const ids = jogadores.map((j) => j.id);
    mesa.mandar({ tipo: "escalar", participacaoIds: ids });
    mesa.mandar({ tipo: "jogar" });

    const rodadas = await Promise.all(
      jogadores.map(async (j) => {
        const r = await retrato(j.cliente, "jogo", (x) => x.rodada?.estado === "emAndamento");
        return r.rodada as NonNullable<RetratoJogo["rodada"]>;
      }),
    );
    const rodada = rodadas[0] as NonNullable<RetratoJogo["rodada"]>;
    expect(rodada.escalados).toHaveLength(JOGADORES);
    // o anti-trapaça (S-05): o maior tempo só passa depois do amarelo e dele mesmo
    const maiorMs = 150 + (JOGADORES - 1) * 7;
    await new Promise((ok) => setTimeout(ok, rodada.duracaoAmareloMs + maiorMs));

    const chegadas = jogadores.map(async (j) => {
      const r = await retrato(j.cliente, "jogo", (x) => x.rodada?.resultado != null);
      return { quando: performance.now(), retrato: r };
    });
    // o jogador `i` mede 150 + 7i ms: o primeiro é o vencedor, sem empate
    const respostas = jogadores.map((j, i) => ({ ...j, ms: 150 + i * 7 }));
    for (const { cliente, ms } of embaralhar(respostas)) {
      const resposta = { tipo: "tempo", ms };
      cliente.mandar({ tipo: "responder", rodadaId: rodada.id, resposta });
    }
    const t0 = performance.now();
    const resultados = await Promise.all(chegadas);
    const medida = Math.max(...resultados.map((r) => r.quando)) - t0;
    console.info(`carga: ${JOGADORES} jogadores, resultado em todos em ${medida.toFixed(0)} ms`);
    expect(medida).toBeLessThan(2000);

    const vencedor = ids[0] as string;
    for (const [i, { retrato: final }] of resultados.entries()) {
      const eu = ids[i] as string;
      expect(final.rodada?.resultado?.vencedores).toEqual([vencedor]);
      expect(final.rodada?.resultado?.ordem).toHaveLength(JOGADORES);
      // o próprio tempo e o do vencedor, e nenhum outro (D-26)
      expect(comTempoAVista(final).sort()).toEqual([...new Set([eu, vencedor])].sort());
      expect(final.rodada?.respostas[eu]).toEqual({ tipo: "tempo", ms: 150 + i * 7 });
    }
    // e em nenhum retrato do caminho, inclusive os do meio da rodada
    for (const { cliente, id } of jogadores) {
      for (const m of cliente.recebidas) {
        if (m.tipo !== "retrato" || m.retrato.tipo !== "jogo") continue;
        const visiveis = [id, ...(m.retrato.rodada?.resultado?.vencedores ?? [])];
        for (const chave of Object.keys(m.retrato.rodada?.respostas ?? {}))
          expect(visiveis).toContain(chave);
        for (const comTempo of comTempoAVista(m.retrato)) expect(visiveis).toContain(comTempo);
      }
    }

    const recusas = clientes.flatMap((c) =>
      c.recebidas.filter((m) => m.tipo === "erro" || m.tipo === "recusa"),
    );
    expect(recusas).toEqual([]);
    expect(fechamentos).toEqual([]);
  }, 30_000);
});
