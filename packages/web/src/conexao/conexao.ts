/**
 * O cliente do WebSocket `/ws/:codigo` (spec §6.10): reconexão com espera crescente, `ola` a cada
 * abertura, vigia de silêncio (§6.4), fechamentos sem volta, espera do limite e a regra de
 * `carga`/`versao` dos retratos (§6.3). O 4401 (JWT da mesa recusado) reconecta com a espera
 * normal, e o `ola` pode ser assíncrono para trazer um JWT renovado.
 *
 * A página oculta suspende a conexão e a visível a retoma (spec E4 §6.8). Cada mensagem chega
 * ao ouvinte com o instante de chegada (base do `performance.now()`) e o número da conexão.
 *
 * O `tentarAgora` (o evento `online` e a tecla TENTAR AGORA da T11, spec E6) troca o
 * `ReconnectingWebSocket` por outro, com as mesmas opções e os mesmos manipuladores. O
 * `reconnect()` não serve (Ruling 7 da E4): depois de uma queda comum o `partysocket@1.3.0` fica
 * preso no `_connectLock` esperando o atraso da tentativa seguinte (`dist/ws.js:338-353`), e o
 * `reconnect()` só zera a espera crescente das próximas, sem abrir nada na hora.
 *
 * Um retrato de tipo que este cliente não conhece (servidor mais novo) não é lixo: vai para o
 * `aoTipoDesconhecido`, sem o log, e o app pede a versão nova.
 */
import {
  esquemaEnvelopeServidor,
  FECHAMENTO,
  type MensagemCliente,
  type MensagemServidor,
  NAO_RECONECTA,
  type Ola,
  SILENCIO_CLIENTE_MS,
  TIPOS_RETRATO,
} from "@bdv/domain";
import ReconnectingWebSocket, { type CloseEvent } from "partysocket/ws";

export type EstadoConexao = "conectando" | "aberta" | "reconectando" | "fechada";

/** O que acompanha cada mensagem entregue ao ouvinte. */
export type MetaMensagem = {
  /** Instante de chegada, na base do `performance.now()`. */
  chegada: number;
  /**
   * Número da conexão em que a mensagem chegou: único na página (a memória da página compara
   * números de conexões diferentes), e sobe a cada abertura, também entre conexões criadas.
   */
  conexao: number;
};

export type Conexao = {
  /**
   * `false` se não estiver aberta ou se o `ola` desta abertura ainda não saiu: nada fica guardado
   * para depois, e o servidor nunca vê comando antes do `ola` (4400 `semOla`).
   */
  enviar(m: MensagemCliente): boolean;
  fechar(): void;
  /** Fecha de propósito: não reconecta e não conta como queda. Estado exposto: "reconectando". */
  suspender(): void;
  /**
   * Suspensa, ou em "reconectando" sem tentativa em curso: reconecta na hora (zera a espera
   * crescente), respeitando a espera de um 4429. Nos outros estados, nada.
   */
  retomar(): void;
  /**
   * Abre um socket novo na hora, se a conexão não está aberta nem fechada, não está suspensa, não
   * há tentativa em `CONNECTING` e não há espera de 4429 em curso; devolve `true` se agiu.
   */
  tentarAgora(): boolean;
  /** O fim (base do `agora`) da espera de um 4429 em curso, ou `null`. */
  esperaLimiteAte(): number | null;
  ouvir(f: (m: MensagemServidor, meta: MetaMensagem) => void): () => void;
  estado(): EstadoConexao;
  aoMudarEstado(f: (e: EstadoConexao, codigoFechamento: number | null) => void): () => void;
};

/**
 * Conta as aberturas de todas as conexões da página: o `reabrir`, a troca de código e a rota que
 * remonta criam outra conexão, e o número não pode recomeçar (a memória da página é de módulo).
 */
let conexoesDaPagina = 0;

/** Espera depois de um 4429 que não veio com `esperarMs`. */
const ESPERA_LIMITE_PADRAO_MS = 60_000;

/** `http(s)://host` → `ws(s)://host/ws/<codigo>`. */
function urlDoJogo(urlServidor: string, codigo: string): string {
  const url = new URL(`/ws/${encodeURIComponent(codigo)}`, urlServidor);
  if (url.protocol === "http:") url.protocol = "ws:";
  else if (url.protocol === "https:") url.protocol = "wss:";
  return url.toString();
}

type Interpretada =
  | { tipo: "ok"; m: MensagemServidor }
  | { tipo: "desconhecido"; retrato: string }
  | { tipo: "lixo" };

const TIPOS_CONHECIDOS: readonly string[] = TIPOS_RETRATO;

function validar(bruto: unknown): MensagemServidor | null {
  // Standard Schema do valibot: síncrono, e o `web` não precisa depender do valibot.
  const resultado = esquemaEnvelopeServidor["~standard"].validate(bruto);
  if (resultado instanceof Promise || resultado.issues !== undefined) return null;
  return resultado.value;
}

function ehObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function interpretar(dado: unknown): Interpretada {
  if (typeof dado !== "string") return { tipo: "lixo" };
  let bruto: unknown;
  try {
    bruto = JSON.parse(dado);
  } catch {
    return { tipo: "lixo" };
  }
  const m = validar(bruto);
  if (m !== null) return { tipo: "ok", m };
  // Um retrato de tipo novo: o envelope é desconhecido só se passa com o tipo trocado por um
  // conhecido; qualquer outro campo quebrado continua lixo.
  if (!ehObjeto(bruto) || bruto.tipo !== "retrato" || !ehObjeto(bruto.retrato)) {
    return { tipo: "lixo" };
  }
  const tipo = bruto.retrato.tipo;
  if (typeof tipo !== "string" || TIPOS_CONHECIDOS.includes(tipo)) return { tipo: "lixo" };
  const trocado = { ...bruto, retrato: { ...bruto.retrato, tipo: "naoExiste" } };
  return validar(trocado) === null ? { tipo: "lixo" } : { tipo: "desconhecido", retrato: tipo };
}

export function criarConexao(p: {
  urlServidor: string;
  codigo: string;
  /** Chamado a cada abertura; pode ser assíncrono (o JWT renovado da mesa). */
  ola: () => Ola | Promise<Ola>;
  WebSocket?: typeof WebSocket;
  /** Relógio de parede, só para o `esperaLimiteAte` (a tela compara com `Date.now()`). */
  agora?: () => number;
  /**
   * Relógio monotônico (S-09) da chegada das mensagens, do vigia de silêncio e da espera do 4429;
   * padrão `performance.now()`. Um relógio de parede que volta 1 h não mexe neles.
   */
  relogio?: () => number;
  log?: (msg: string) => void;
  /** Um retrato de tipo que este cliente não conhece chegou (o servidor é mais novo). */
  aoTipoDesconhecido?: (tipo: string) => void;
}): Conexao {
  const agora = p.agora ?? Date.now;
  const relogio = p.relogio ?? (() => performance.now());
  const log = p.log ?? ((msg: string) => console.warn(msg));
  const ouvintes = new Set<(m: MensagemServidor, meta: MetaMensagem) => void>();
  const ouvintesEstado = new Set<(e: EstadoConexao, c: number | null) => void>();

  let estado: EstadoConexao = "conectando";
  let fechadaPorNos = false;
  /** Suspensa pela página (oculta): fechou de propósito e só volta no `retomar`. */
  let suspensa = false;
  let ultimaMensagem = 0;
  let vigia: ReturnType<typeof setTimeout> | undefined;
  let esperaLimite: ReturnType<typeof setTimeout> | undefined;
  let esperarMs: number | null = null;
  /** Instante (`relogio`) em que a espera do último 4429 acaba; 0 sem espera. */
  let fimEsperaLimite = 0;
  let ultimaCarga: string | null = null;
  let ultimaVersao = Number.NEGATIVE_INFINITY;
  /** Conta as aberturas: o `ola` assíncrono só vai para o socket que o pediu. */
  let abertura = 0;
  /** A abertura cujo `ola` já saiu: antes disso, `enviar` devolve `false`. */
  let olaEnviadoNaAbertura = -1;
  /** O número desta abertura na página (só no `onopen`; o `abertura` também sobe no `onclose`). */
  let numeroDestaConexao = 0;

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
      const restante = ultimaMensagem + SILENCIO_CLIENTE_MS - relogio();
      if (restante > 0) armarVigia(restante);
      else {
        log("conexão em silêncio; reconectando");
        socket.reconnect();
      }
    }, ms);
  }

  /** O socket com as opções e os manipuladores de sempre; o `tentarAgora` cria outro. */
  function criarSocket(): ReconnectingWebSocket {
    const s = new ReconnectingWebSocket(urlDoJogo(p.urlServidor, p.codigo), undefined, {
      WebSocket: p.WebSocket,
      minReconnectionDelay: 500,
      maxReconnectionDelay: 8000,
      reconnectionDelayGrowFactor: 2,
      connectionTimeout: 5000,
      maxEnqueuedMessages: 0,
      shouldReconnectOnClose: (e: CloseEvent) =>
        !NAO_RECONECTA.includes(e.code) && e.code !== FECHAMENTO.limite,
    });
    s.onopen = aoAbrir;
    s.onmessage = aoReceber;
    s.onclose = aoFechar;
    return s;
  }

  /** Manda o `ola` se ainda é a mesma abertura e o socket segue aberto; senão o descarta. */
  function mandarOla(daAbertura: number, ola: Ola) {
    if (daAbertura !== abertura || socket.readyState !== ReconnectingWebSocket.OPEN) return;
    socket.send(JSON.stringify(ola));
    olaEnviadoNaAbertura = abertura;
  }

  function cancelarEsperaLimite() {
    clearTimeout(esperaLimite);
    esperaLimite = undefined;
  }

  /**
   * Reconecta já, ou no fim da espera de um 4429 que ainda não acabou.
   *
   * Limite aceito: se o `partysocket` está esperando o atraso de uma tentativa anterior
   * (`_connectLock`, `partysocket@1.3.0` `dist/ws.js:338-353`), o `reconnect()` não cria o socket
   * na hora: a tentativa sai no fim desse atraso, de até 8 s (`maxReconnectionDelay`). Ele só zera
   * a espera crescente das próximas. Não mexemos nos internos do `partysocket`.
   */
  function reconectarRespeitandoLimite() {
    cancelarEsperaLimite();
    const falta = fimEsperaLimite - relogio();
    if (falta > 0) {
      esperaLimite = setTimeout(() => {
        esperaLimite = undefined;
        fimEsperaLimite = 0;
        socket.reconnect();
      }, falta);
      return;
    }
    fimEsperaLimite = 0;
    socket.reconnect();
  }

  function aoAbrir() {
    abertura += 1;
    conexoesDaPagina += 1;
    numeroDestaConexao = conexoesDaPagina;
    fimEsperaLimite = 0;
    const daAbertura = abertura;
    ultimaCarga = null;
    ultimaVersao = Number.NEGATIVE_INFINITY;
    // a espera de um limite de outra conexão não vale para um 4429 desta
    esperarMs = null;
    ultimaMensagem = relogio();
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
          // suspensa, a conexão não reconecta sozinha
          if (daAbertura !== abertura || fechadaPorNos || suspensa) return;
          log("ola falhou; reconectando");
          socket.reconnect();
        },
      );
    } else mandarOla(daAbertura, ola);
    mudar("aberta", null);
  }

  function aoReceber(evento: MessageEvent) {
    ultimaMensagem = relogio();
    // O `timeStamp` já vem na base do `performance.now()`; 0 ou um carimbo de outra base (maior
    // que o relógio) vira o relógio de agora.
    const agoraMonotonico = relogio();
    const chegada =
      evento.timeStamp > 0 && evento.timeStamp <= agoraMonotonico
        ? evento.timeStamp
        : agoraMonotonico;
    const meta: MetaMensagem = { chegada, conexao: numeroDestaConexao };
    const interpretada = interpretar(evento.data);
    if (interpretada.tipo === "desconhecido") {
      p.aoTipoDesconhecido?.(interpretada.retrato);
      return;
    }
    if (interpretada.tipo === "lixo") {
      log("mensagem inválida do servidor ignorada");
      return;
    }
    const m = interpretada.m;
    if (m.tipo === "retrato") {
      if (m.carga === ultimaCarga && m.versao <= ultimaVersao) return;
      ultimaCarga = m.carga;
      ultimaVersao = m.versao;
    }
    if (m.tipo === "erro" && m.erro === "limite") esperarMs = m.esperarMs ?? null;
    for (const f of ouvintes) f(m, meta);
  }

  function aoFechar(evento: CloseEvent) {
    abertura += 1;
    pararVigia();
    if (fechadaPorNos) {
      if (estado !== "fechada") mudar("fechada", null);
      return;
    }
    if (suspensa) {
      if (estado !== "reconectando") mudar("reconectando", null);
      return;
    }
    if (NAO_RECONECTA.includes(evento.code)) {
      mudar("fechada", evento.code);
      return;
    }
    if (evento.code === FECHAMENTO.limite) {
      const espera = esperarMs ?? ESPERA_LIMITE_PADRAO_MS;
      esperarMs = null;
      cancelarEsperaLimite();
      fimEsperaLimite = relogio() + espera;
      esperaLimite = setTimeout(() => {
        esperaLimite = undefined;
        fimEsperaLimite = 0;
        socket.reconnect();
      }, espera);
    }
    mudar("reconectando", evento.code);
  }

  let socket = criarSocket();

  return {
    enviar(m) {
      if (socket.readyState !== ReconnectingWebSocket.OPEN) return false;
      // o `ola` desta abertura ainda não saiu (o assíncrono da E5)
      if (olaEnviadoNaAbertura !== abertura) return false;
      return socket.send(JSON.stringify(m));
    },
    fechar() {
      fechadaPorNos = true;
      pararVigia();
      cancelarEsperaLimite();
      socket.close();
      if (estado !== "fechada") mudar("fechada", null);
    },
    suspender() {
      if (estado === "fechada") return;
      suspensa = true;
      pararVigia();
      // a espera de um 4429 continua valendo: o `fimEsperaLimite` fica guardado para o `retomar`
      cancelarEsperaLimite();
      socket.close();
      // sem socket aberto ou conectando o `close` não dispara o `onclose`
      if (estado !== "reconectando") mudar("reconectando", null);
    },
    retomar() {
      if (estado === "fechada") return;
      if (suspensa) {
        suspensa = false;
        reconectarRespeitandoLimite();
        return;
      }
      if (estado !== "reconectando") return;
      // `reconnect()` com uma tentativa em `CONNECTING` a fecha com um `close` sintético
      // (`partysocket@1.3.0` `dist/ws.js:232-245, 409-420`)
      if (socket.readyState === ReconnectingWebSocket.CONNECTING) return;
      // a espera de um 4429 ainda em curso já tem o timer dela
      if (esperaLimite !== undefined && fimEsperaLimite - relogio() > 0) return;
      reconectarRespeitandoLimite();
    },
    tentarAgora() {
      if (estado === "aberta" || estado === "fechada" || suspensa) return false;
      if (socket.readyState === ReconnectingWebSocket.CONNECTING) return false;
      if (fimEsperaLimite > relogio()) return false;
      // a espera de um 4429 que já acabou no relógio (timer atrasado) não derruba o socket novo
      cancelarEsperaLimite();
      fimEsperaLimite = 0;
      // o socket velho sai sem avisar ninguém: nem estado, nem queda, nem `ola` atrasado
      const velho = socket;
      velho.onopen = null;
      velho.onmessage = null;
      velho.onclose = null;
      velho.close();
      abertura += 1;
      socket = criarSocket();
      return true;
    },
    // monotônico por dentro, relógio de parede por fora: a `TelaDaConexao` compara com `Date.now()`
    esperaLimiteAte: () => {
      const falta = fimEsperaLimite - relogio();
      return fimEsperaLimite === 0 || falta <= 0 ? null : Math.ceil(agora() + falta);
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
