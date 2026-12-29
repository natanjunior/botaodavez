import type { MensagemServidor } from "@bdv/domain";
import WebSocket from "ws";

/** A origem que o servidor de teste aceita; o `conectar` a manda por padrão. */
export const ORIGEM_TESTE = "http://localhost:5173";

export type ClienteTeste = {
  /** Próxima mensagem (do tipo pedido, descartando as outras). Rejeita no prazo ou no fechamento. */
  proximo<T extends MensagemServidor["tipo"]>(
    tipo?: T,
    prazoMs?: number,
  ): Promise<Extract<MensagemServidor, { tipo: T }>>;
  /** Objeto vai como JSON; texto vai como está. */
  mandar(m: unknown): void;
  /** O socket abriu (depois do `ola`, se houver). */
  aberto: Promise<void>;
  /** Código de fechamento. */
  fechou: Promise<number>;
  pararDeResponderPing(): void;
  /** Todas as mensagens recebidas, inclusive as já consumidas pelo `proximo`. */
  recebidas: MensagemServidor[];
  /** O `Date.now()` da chegada de cada uma das `recebidas`, na mesma posição. */
  chegadas: number[];
  fechar(): void;
};

/**
 * Cliente WebSocket de teste. Manda o `ola` (se houver) ao abrir. O `autoPong` fica desligado e o
 * pong é respondido à mão, porque o `ws` lê essa opção uma vez só.
 */
export function conectar(
  urlWs: string,
  codigo: string,
  ola: Record<string, unknown> | null,
  opcoes: { origin?: string | null } = {},
): ClienteTeste {
  const origin = opcoes.origin === undefined ? ORIGEM_TESTE : opcoes.origin;
  const ws = new WebSocket(`${urlWs}/ws/${encodeURIComponent(codigo)}`, {
    autoPong: false,
    ...(origin !== null && { origin }),
  });
  let responder = true;
  ws.on("ping", (d) => {
    if (responder) ws.pong(d);
  });
  ws.on("error", () => {});

  const recebidas: MensagemServidor[] = [];
  const chegadas: number[] = [];
  const fila: MensagemServidor[] = [];
  let espera: (() => void) | null = null;
  let codigoFechamento: number | null = null;

  const fechou = new Promise<number>((resolver) => {
    ws.on("close", (codigoWs) => {
      codigoFechamento = codigoWs;
      resolver(codigoWs);
      espera?.();
    });
    // upgrade recusado (403): o `ws` dá `unexpected-response` e fecha com 1006
  });
  const aberto = new Promise<void>((resolver) => {
    ws.on("open", () => {
      if (ola !== null) ws.send(JSON.stringify(ola));
      resolver();
    });
  });
  ws.on("message", (dado) => {
    const m = JSON.parse(dado.toString()) as MensagemServidor;
    recebidas.push(m);
    chegadas.push(Date.now());
    fila.push(m);
    espera?.();
  });

  return {
    recebidas,
    chegadas,
    aberto,
    fechou,
    mandar(m) {
      ws.send(typeof m === "string" ? m : JSON.stringify(m));
    },
    pararDeResponderPing() {
      responder = false;
    },
    fechar() {
      ws.terminate();
    },
    proximo(tipo, prazoMs = 3000) {
      return new Promise((resolver, rejeitar) => {
        const limite = setTimeout(() => {
          espera = null;
          rejeitar(new Error(`Sem mensagem ${tipo ?? ""} em ${prazoMs} ms`));
        }, prazoMs);
        const conferir = () => {
          while (fila.length > 0) {
            const m = fila.shift() as MensagemServidor;
            if (tipo === undefined || m.tipo === tipo) {
              clearTimeout(limite);
              espera = null;
              resolver(m as Extract<MensagemServidor, { tipo: NonNullable<typeof tipo> }>);
              return;
            }
          }
          if (codigoFechamento !== null) {
            clearTimeout(limite);
            espera = null;
            rejeitar(new Error(`Fechou com ${codigoFechamento} antes de ${tipo ?? "mensagem"}`));
          }
        };
        espera = conferir;
        conferir();
      });
    },
  };
}

/** O amarelo mais longo do jogo padrão: a espera quando a rodada ainda não chegou a este cliente. */
const AMARELO_MAX_MS = 3500;

/**
 * Quanto falta para um `tempo` de `ms` passar no anti-trapaça (S-05): o servidor recusa o tempo
 * mandado antes da entrega + amarelo + `ms`, e a chegada da rodada a este cliente nunca é antes da
 * entrega. Conta do primeiro retrato com a rodada; sem ele, do agora com o amarelo mais longo.
 */
export function esperaDoTempo(c: ClienteTeste, rodadaId: string, ms: number): number {
  const i = c.recebidas.findIndex(
    (m) => m.tipo === "retrato" && m.retrato.tipo === "jogo" && m.retrato.rodada?.id === rodadaId,
  );
  const m = c.recebidas[i];
  const chegada = c.chegadas[i];
  if (m?.tipo !== "retrato" || m.retrato.tipo !== "jogo" || chegada === undefined)
    return AMARELO_MAX_MS + ms;
  const duracao = m.retrato.rodada?.duracaoAmareloMs ?? AMARELO_MAX_MS;
  return Math.max(0, chegada + duracao + ms - Date.now());
}

/** Manda o `responder` quando ele pode passar: `tempo` espera o `esperaDoTempo`; o resto, na hora. */
export async function responderQuandoPossivel(
  c: ClienteTeste,
  rodadaId: string,
  resposta: { tipo: string; ms?: number },
): Promise<void> {
  if (resposta.tipo === "tempo" && typeof resposta.ms === "number") {
    const espera = esperaDoTempo(c, rodadaId, resposta.ms);
    if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
  }
  c.mandar({ tipo: "responder", rodadaId, resposta });
}
