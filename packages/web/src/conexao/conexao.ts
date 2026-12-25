/**
 * O cliente do WebSocket `/ws/:codigo` (spec §6.10): reconexão com espera crescente, `ola` a cada
 * abertura, vigia de silêncio (§6.4), fechamentos sem volta, espera do limite e a regra de
 * `carga`/`versao` dos retratos (§6.3). O 4401 (JWT da mesa recusado) reconecta com a espera
 * normal, e o `ola` pode ser assíncrono para trazer um JWT renovado.
 */
import {
  esquemaEnvelopeServidor,
  FECHAMENTO,
  type MensagemCliente,
  type MensagemServidor,
  NAO_RECONECTA,
  type Ola,
  SILENCIO_CLIENTE_MS,
} from "@bdv/domain";
import ReconnectingWebSocket, { type CloseEvent } from "partysocket/ws";

export type EstadoConexao = "conectando" | "aberta" | "reconectando" | "fechada";

export type Conexao = {
  /** `false` se não estiver aberta: nada fica guardado para depois. */
  enviar(m: MensagemCliente): boolean;
  fechar(): void;
  ouvir(f: (m: MensagemServidor) => void): () => void;
  estado(): EstadoConexao;
  aoMudarEstado(f: (e: EstadoConexao, codigoFechamento: number | null) => void): () => void;
};

/** Espera depois de um 4429 que não veio com `esperarMs`. */
const ESPERA_LIMITE_PADRAO_MS = 60_000;

/** `http(s)://host` → `ws(s)://host/ws/<codigo>`. */
function urlDoJogo(urlServidor: string, codigo: string): string {
  const url = new URL(`/ws/${encodeURIComponent(codigo)}`, urlServidor);
  if (url.protocol === "http:") url.protocol = "ws:";
  else if (url.protocol === "https:") url.protocol = "wss:";
  return url.toString();
}

function interpretar(dado: unknown): MensagemServidor | null {
  if (typeof dado !== "string") return null;
  let bruto: unknown;
  try {
    bruto = JSON.parse(dado);
  } catch {
    return null;
  }
  // Standard Schema do valibot: síncrono, e o `web` não precisa depender do valibot.
  const resultado = esquemaEnvelopeServidor["~standard"].validate(bruto);
  if (resultado instanceof Promise || resultado.issues !== undefined) return null;
  return resultado.value;
}

export function criarConexao(p: {
  urlServidor: string;
  codigo: string;
  /** Chamado a cada abertura; pode ser assíncrono (o JWT renovado da mesa). */
  ola: () => Ola | Promise<Ola>;
  WebSocket?: typeof WebSocket;
  agora?: () => number;
  log?: (msg: string) => void;
}): Conexao {
  const agora = p.agora ?? Date.now;
  const log = p.log ?? ((msg: string) => console.warn(msg));
  const ouvintes = new Set<(m: MensagemServidor) => void>();
  const ouvintesEstado = new Set<(e: EstadoConexao, c: number | null) => void>();

  let estado: EstadoConexao = "conectando";
  let fechadaPorNos = false;
  let ultimaMensagem = 0;
  let vigia: ReturnType<typeof setTimeout> | undefined;
  let esperaLimite: ReturnType<typeof setTimeout> | undefined;
  let esperarMs: number | null = null;
  let ultimaCarga: string | null = null;
  let ultimaVersao = Number.NEGATIVE_INFINITY;
  /** Conta as aberturas: o `ola` assíncrono só vai para o socket que o pediu. */
  let abertura = 0;

  function mudar(novo: EstadoConexao, codigo: number | null) {
    estado = novo;
    for (const f of ouvintesEstado) f(novo, codigo);
  }

  function pararVigia() {
    clearTimeout(vigia);
    vigia = undefined;
  }

  /** Dispara no fim do prazo contado da última mensagem; se chegou outra, reagenda. */
  function armarVigia(ms: number) {
    vigia = setTimeout(() => {
      const restante = ultimaMensagem + SILENCIO_CLIENTE_MS - agora();
      if (restante > 0) armarVigia(restante);
      else {
        log("conexão em silêncio; reconectando");
        socket.reconnect();
      }
    }, ms);
  }

  const socket = new ReconnectingWebSocket(urlDoJogo(p.urlServidor, p.codigo), undefined, {
    WebSocket: p.WebSocket,
    minReconnectionDelay: 500,
    maxReconnectionDelay: 8000,
    reconnectionDelayGrowFactor: 2,
    connectionTimeout: 5000,
    maxEnqueuedMessages: 0,
    shouldReconnectOnClose: (e: CloseEvent) =>
      !NAO_RECONECTA.includes(e.code) && e.code !== FECHAMENTO.limite,
  });

  /** Manda o `ola` se ainda é a mesma abertura e o socket segue aberto; senão o descarta. */
  function mandarOla(daAbertura: number, ola: Ola) {
    if (daAbertura !== abertura || socket.readyState !== ReconnectingWebSocket.OPEN) return;
    socket.send(JSON.stringify(ola));
  }

  socket.onopen = () => {
    abertura += 1;
    const daAbertura = abertura;
    ultimaCarga = null;
    ultimaVersao = Number.NEGATIVE_INFINITY;
    // a espera de um limite de outra conexão não vale para um 4429 desta
    esperarMs = null;
    ultimaMensagem = agora();
    pararVigia();
    armarVigia(SILENCIO_CLIENTE_MS);
    let ola: Ola | Promise<Ola>;
    try {
      ola = p.ola();
    } catch (e) {
      ola = Promise.reject(e);
    }
    if (ola instanceof Promise) {
      ola.then(
        (pronto) => mandarOla(daAbertura, pronto),
        () => {
          if (daAbertura !== abertura || fechadaPorNos) return;
          log("ola falhou; reconectando");
          socket.reconnect();
        },
      );
    } else mandarOla(daAbertura, ola);
    mudar("aberta", null);
  };

  socket.onmessage = (evento: MessageEvent) => {
    ultimaMensagem = agora();
    const m = interpretar(evento.data);
    if (m === null) {
      log("mensagem inválida do servidor ignorada");
      return;
    }
    if (m.tipo === "retrato") {
      if (m.carga === ultimaCarga && m.versao <= ultimaVersao) return;
      ultimaCarga = m.carga;
      ultimaVersao = m.versao;
    }
    if (m.tipo === "erro" && m.erro === "limite") esperarMs = m.esperarMs ?? null;
    for (const f of ouvintes) f(m);
  };

  socket.onclose = (evento: CloseEvent) => {
    abertura += 1;
    pararVigia();
    if (fechadaPorNos) {
      if (estado !== "fechada") mudar("fechada", null);
      return;
    }
    if (NAO_RECONECTA.includes(evento.code)) {
      mudar("fechada", evento.code);
      return;
    }
    if (evento.code === FECHAMENTO.limite) {
      const espera = esperarMs ?? ESPERA_LIMITE_PADRAO_MS;
      esperarMs = null;
      clearTimeout(esperaLimite);
      esperaLimite = setTimeout(() => socket.reconnect(), espera);
    }
    mudar("reconectando", evento.code);
  };

  return {
    enviar(m) {
      if (socket.readyState !== ReconnectingWebSocket.OPEN) return false;
      return socket.send(JSON.stringify(m));
    },
    fechar() {
      fechadaPorNos = true;
      pararVigia();
      clearTimeout(esperaLimite);
      socket.close();
      if (estado !== "fechada") mudar("fechada", null);
    },
    ouvir(f) {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    estado: () => estado,
    aoMudarEstado(f) {
      ouvintesEstado.add(f);
      return () => ouvintesEstado.delete(f);
    },
  };
}
