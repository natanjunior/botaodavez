/** O WebSocket `/ws/:codigo`: aperto de mão, batimento e limites (spec §6.3, §6.4, §6.9). */

import {
  BATIDA_MS,
  esquemaMensagemCliente,
  esquemaOla,
  FECHAMENTO,
  type MensagemServidor,
  normalizarCodigo,
  type Ola,
  PRAZO_OLA_MS,
  projetar,
  TAMANHO_MAX_QUADRO,
} from "@bdv/domain";
import { upgradeWebSocket } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Hono } from "hono";
import * as v from "valibot";
import { type WebSocket, WebSocketServer } from "ws";
import { hashToken, segredoIgual, type VerificarJwt } from "./auth.ts";
import { type Cerebro, publicoDe } from "./cerebro/cerebro.ts";
import type { Cliente, Credencial, Dependencias } from "./cerebro/tipos.ts";
import type { Config } from "./config.ts";
import { ipDe, type Limites } from "./limite.ts";
import type { Log } from "./log.ts";
import { BancoIndisponivel } from "./persistencia/repositorio.ts";
import type { Salao } from "./salao.ts";

/** Estouros seguidos do limite por socket que fecham o socket com 4429. */
const ESTOUROS_PARA_FECHAR = 3;
/**
 * Quadros guardados enquanto o aperto de mão espera o banco ou o JWKS. Os de sobra são
 * descartados em silêncio: responder deixaria o `naoExiste` com mensagem, e a demora maior do
 * código que existe viraria um oráculo.
 */
const MAX_PENDENTES = 50;
/** Até quando o `encerrar` espera o `close` de cada socket derrubado. */
const PRAZO_ENCERRAR_MS = 2000;
/** Quanto o `encerrar` espera o aperto do `close(1012)` antes de derrubar o socket. */
const PRAZO_FECHAR_LIMPO_MS = 500;
/** Compressão só para quadros a partir de 1 KB (o retrato; S-04). */
const LIMIAR_COMPRESSAO = 1024;

type Verificacao = { vivo(): void; morto(): void; cancelar(): void };

/** O que cada socket aberto guarda, para o batimento e o `verificar`. */
type Socket = {
  raw: WebSocket;
  vivo: boolean;
  /** Já passou do aperto de mão: recebe a `batida`. */
  pronto: boolean;
  verificacoes: Set<Verificacao>;
};

export function instalarWebSocket(p: {
  salao: Salao;
  verificarJwt: VerificarJwt;
  limites: Limites;
  config: Config;
  log: Log;
  deps: Dependencias;
  tempos?: { prazoOlaMs: number; batidaMs: number };
}): { rotas(app: Hono): void; wss: WebSocketServer; encerrar(): Promise<void> } {
  const { salao, verificarJwt, limites, config, log, deps } = p;
  const prazoOlaMs = p.tempos?.prazoOlaMs ?? PRAZO_OLA_MS;
  const batidaMs = p.tempos?.batidaMs ?? BATIDA_MS;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: TAMANHO_MAX_QUADRO,
    perMessageDeflate: { threshold: LIMIAR_COMPRESSAO },
  });
  const sockets = new Map<WebSocket, Socket>();
  /** O `encerrar` esperando o último `close`. */
  let aoEsvaziar: (() => void) | null = null;
  /** Desde o `encerrar`, todo upgrade novo é recusado com 503 antes do 101 (T5). */
  let encerrando = false;

  /** Nenhum destes lança: um erro do socket dentro do `difundir` pularia o `enfileirar`. */
  function enviar(raw: WebSocket, m: MensagemServidor): void {
    try {
      if (raw.readyState === raw.OPEN) raw.send(JSON.stringify(m));
    } catch (e) {
      log.aviso("wsEnviar", { mensagem: String(e) });
    }
  }
  function fechar(raw: WebSocket, codigo: number): void {
    try {
      raw.close(codigo);
    } catch (e) {
      log.aviso("wsFechar", { mensagem: String(e) });
    }
  }
  function terminar(raw: WebSocket): void {
    try {
      raw.terminate();
    } catch (e) {
      log.aviso("wsTerminar", { mensagem: String(e) });
    }
  }
  function pingar(raw: WebSocket): void {
    try {
      raw.ping();
    } catch (e) {
      log.aviso("wsPing", { mensagem: String(e) });
    }
  }

  /**
   * A resposta uniforme (CEN-10, CEN-11) do código malformado, que nem chega ao aperto de mão:
   * gasta a ficha do `naoExiste` como qualquer outro motivo.
   */
  function responderNaoExiste(raw: WebSocket, ip: string): void {
    if (limites.naoExiste(ip)) fechar(raw, FECHAMENTO.naoExiste);
    else recusarPorLimite(raw, ip);
  }

  /** O `limite` do `naoExiste`, igual para qualquer código: o que existe também é recusado. */
  function recusarPorLimite(raw: WebSocket, ip: string): void {
    enviar(raw, { tipo: "erro", erro: "limite", esperarMs: limites.esperaMs(`naoExiste:${ip}`) });
    fechar(raw, FECHAMENTO.limite);
  }

  function criarCliente(s: Socket): Cliente {
    return {
      id: deps.novoId(),
      enviar: (m) => enviar(s.raw, m),
      fechar: (codigo) => fechar(s.raw, codigo),
      encerrar: () => terminar(s.raw),
      // Cada chamada tem o próprio prazo; o próximo pong resolve todas as pendentes.
      verificar(prazoMs, r) {
        const verificacao: Verificacao = {
          vivo: r.vivo,
          morto: r.morto,
          cancelar: deps.agendar(() => {
            if (s.verificacoes.delete(verificacao)) r.morto();
          }, prazoMs),
        };
        s.verificacoes.add(verificacao);
        pingar(s.raw);
      },
    };
  }

  /** Roda um callback do cérebro sem deixar o erro escapar do handler do socket. */
  function protegido(onde: string, fn: () => void): void {
    try {
      fn();
    } catch (e) {
      log.erro(onde, { mensagem: e instanceof Error ? e.message : String(e) });
    }
  }

  function resolverVerificacoes(s: Socket, como: "vivo" | "morto"): void {
    const todas = [...s.verificacoes];
    s.verificacoes.clear();
    for (const verificacao of todas) {
      verificacao.cancelar();
      protegido("wsVerificar", verificacao[como]);
    }
  }

  let cancelarBatida: (() => void) | null = null;
  function bater(): void {
    for (const s of sockets.values()) {
      if (!s.vivo) {
        terminar(s.raw);
        continue;
      }
      s.vivo = false;
      pingar(s.raw);
      if (s.pronto) enviar(s.raw, { tipo: "batida" });
    }
    cancelarBatida = deps.agendar(bater, batidaMs);
  }
  cancelarBatida = deps.agendar(bater, batidaMs);

  /** Um socket, do `open` ao `close`. */
  function conexao(codigo: string | null, ip: string) {
    let s: Socket | null = null;
    let fase: "ola" | "apertando" | "pronto" | "fechado" = "ola";
    let cancelarPrazoOla: (() => void) | null = null;
    let jogo: { cerebro: Cerebro; cliente: Cliente } | null = null;
    const balde = limites.porSocket();
    let estouros = 0;
    const pendentes: unknown[] = [];

    function quadro(dado: unknown): void {
      if (s === null || jogo === null) return;
      const { raw } = s;
      if (!balde.tirar()) {
        estouros += 1;
        enviar(raw, { tipo: "erro", erro: "limite", esperarMs: balde.esperaMs() });
        if (estouros >= ESTOUROS_PARA_FECHAR) fechar(raw, FECHAMENTO.limite);
        return;
      }
      estouros = 0;
      let json: unknown;
      try {
        if (typeof dado !== "string") throw new Error("quadro binário");
        json = JSON.parse(dado);
      } catch {
        enviar(raw, { tipo: "erro", erro: "mensagemInvalida" });
        return;
      }
      const lida = v.safeParse(esquemaMensagemCliente, json);
      if (!lida.success) {
        enviar(raw, { tipo: "erro", erro: "mensagemInvalida" });
        return;
      }
      const mensagem = lida.output;
      if (mensagem.tipo === "pedirEntrada" && !limites.pedirEntrada(ip, jogo.cerebro.codigo)) {
        const esperarMs = limites.esperaMs(`pedirEntrada:${ip}:${jogo.cerebro.codigo}`);
        enviar(raw, { tipo: "erro", erro: "limite", esperarMs });
        return;
      }
      try {
        jogo.cerebro.receber(jogo.cliente, mensagem);
      } catch (e) {
        log.erro("wsReceber", {
          comando: mensagem.tipo,
          codigo: jogo.cerebro.codigo,
          mensagem: e instanceof Error ? e.message : String(e),
        });
        enviar(raw, { tipo: "erro", erro: "interno" });
      }
    }

    /**
     * `sub` é o do JWT da mesa, já verificado antes do banco. No celular, o JWT opcional que não
     * passa (inválido ou JWKS fora) só deixa o jogador sem a marca de organizador.
     */
    async function resolverCredencial(
      ola: Ola,
      jogo: { organizadorId: string; segredoTelao: string },
      sub: string | null,
    ): Promise<Credencial | null> {
      switch (ola.papel) {
        case "jogador": {
          const jwt = ola.jwt === undefined ? null : await verificarJwt(ola.jwt);
          const organizador = jwt?.ok === true && jwt.sub === jogo.organizadorId;
          return { papel: "jogador", identidade: hashToken(ola.token), organizador };
        }
        case "organizador":
          return sub === jogo.organizadorId ? { papel: "organizador" } : null;
        case "telao":
          return segredoIgual(ola.segredo, jogo.segredoTelao) ? { papel: "telao" } : null;
      }
    }

    /** Lido por função: o TypeScript não desfaz o estreitamento de `fase` depois de um `await`. */
    const fechado = () => fase === "fechado";

    /**
     * A resposta uniforme (CEN-10, CEN-11): todos os motivos fecham com 4404 sem mensagem, e a
     * ficha reservada no começo do aperto fica gasta. Nada distingue um código que existe.
     */
    function naoExiste(raw: WebSocket): void {
      fase = "fechado";
      fechar(raw, FECHAMENTO.naoExiste);
    }

    /** O aperto terminou bem (ou falhou pelo servidor): a ficha reservada volta ao balde. */
    let fichaDevolvida = false;
    function devolverFicha(): void {
      if (fichaDevolvida) return;
      fichaDevolvida = true;
      limites.devolver(`naoExiste:${ip}`);
    }

    /**
     * A ficha do `naoExiste` é reservada aqui, antes do primeiro `await` (Rulings 10 e 12): sem
     * ficha, todo código é recusado igual, sem olhar o banco, e no máximo `fichas` apertos do IP
     * correm ao mesmo tempo. Volta ao balde só no sucesso, na falha do servidor e no JWT da mesa
     * recusado (que não é `naoExiste`); o `naoExiste`, o limite e o cliente que some no meio a
     * deixam gasta.
     */
    async function apertarMao(sock: Socket, cod: string, ola: Ola): Promise<void> {
      const { raw } = sock;
      if (!limites.naoExiste(ip)) {
        fase = "fechado";
        recusarPorLimite(raw, ip);
        return;
      }
      // O JWT da mesa é conferido antes do banco (Ruling 16): a resposta não depende do código.
      // Inválido ou vencido fecha com 4401 e o JWKS fora com 4503; a ficha volta nos dois.
      let sub: string | null = null;
      if (ola.papel === "organizador") {
        const jwt = await verificarJwt(ola.jwt);
        if (fechado()) return;
        if (!jwt.ok) {
          fase = "fechado";
          devolverFicha();
          if (jwt.motivo === "indisponivel") {
            enviar(raw, { tipo: "erro", erro: "bancoIndisponivel" });
            fechar(raw, FECHAMENTO.bancoIndisponivel);
          } else {
            enviar(raw, { tipo: "erro", erro: "naoAutenticado" });
            fechar(raw, FECHAMENTO.naoAutenticado);
          }
          return;
        }
        sub = jwt.sub;
      }
      let reserva: Awaited<ReturnType<Salao["obter"]>>;
      try {
        reserva = await salao.obter(cod);
      } catch (e) {
        if (fechado()) return;
        fase = "fechado";
        devolverFicha();
        if (e instanceof BancoIndisponivel) {
          enviar(raw, { tipo: "erro", erro: "bancoIndisponivel" });
          fechar(raw, FECHAMENTO.bancoIndisponivel);
        } else {
          log.erro("wsObter", { codigo: cod, mensagem: String(e) });
          enviar(raw, { tipo: "erro", erro: "interno" });
          fechar(raw, FECHAMENTO.interno);
        }
        return;
      }
      if (fechado()) {
        reserva?.liberar();
        return;
      }
      if (reserva === null) {
        naoExiste(raw);
        return;
      }
      try {
        const credencial = await resolverCredencial(ola, reserva, sub);
        if (fechado()) return;
        const { cerebro } = reserva;
        if (
          credencial === null ||
          projetar(cerebro.estado(), publicoDe(cerebro.estado(), credencial)).tipo === "naoExiste"
        ) {
          naoExiste(raw);
          return;
        }
        const cliente = criarCliente(sock);
        jogo = { cerebro, cliente };
        fase = "pronto";
        sock.pronto = true;
        devolverFicha();
        cerebro.entrar(cliente, credencial);
        for (const dado of pendentes.splice(0)) quadro(dado);
      } finally {
        reserva.liberar();
      }
    }

    return {
      onOpen(_evt: unknown, ws: { raw?: unknown }) {
        const raw = ws.raw as WebSocket;
        const sock: Socket = { raw, vivo: true, pronto: false, verificacoes: new Set() };
        s = sock;
        sockets.set(raw, sock);
        raw.on("pong", () => {
          sock.vivo = true;
          resolverVerificacoes(sock, "vivo");
        });
        if (codigo === null) {
          fase = "fechado";
          responderNaoExiste(raw, ip);
          return;
        }
        cancelarPrazoOla = deps.agendar(() => {
          cancelarPrazoOla = null;
          if (fase === "ola") fechar(raw, FECHAMENTO.olaAtrasado);
        }, prazoOlaMs);
      },
      onMessage(evt: { data: unknown }) {
        if (s === null) return;
        const dado = evt.data;
        if (fase === "pronto") {
          quadro(dado);
          return;
        }
        if (fase === "apertando") {
          if (pendentes.length < MAX_PENDENTES) pendentes.push(dado);
          return;
        }
        if (fase !== "ola" || codigo === null) return;
        cancelarPrazoOla?.();
        cancelarPrazoOla = null;
        let ola: Ola | null = null;
        try {
          if (typeof dado === "string") {
            const lido = v.safeParse(esquemaOla, JSON.parse(dado));
            if (lido.success) ola = lido.output;
          }
        } catch {
          // JSON inválido: cai no semOla abaixo
        }
        if (ola === null) {
          fase = "fechado";
          fechar(s.raw, FECHAMENTO.semOla);
          return;
        }
        fase = "apertando";
        apertarMao(s, codigo, ola).catch((e: unknown) => {
          log.erro("wsAperto", { mensagem: String(e) });
          if (s !== null && fase !== "fechado") {
            fase = "fechado";
            devolverFicha();
            enviar(s.raw, { tipo: "erro", erro: "interno" });
            fechar(s.raw, FECHAMENTO.interno);
          }
        });
      },
      onClose() {
        fase = "fechado";
        cancelarPrazoOla?.();
        cancelarPrazoOla = null;
        pendentes.length = 0;
        if (s === null) return;
        sockets.delete(s.raw);
        const atual = jogo;
        if (atual !== null) protegido("wsSair", () => atual.cerebro.sair(atual.cliente));
        // Já saiu do cérebro: o `morto` de quem ainda esperava não acha mais nada.
        resolverVerificacoes(s, "morto");
        if (sockets.size === 0) aoEsvaziar?.();
      },
    };
  }

  return {
    wss,
    rotas(app) {
      app.get(
        "/ws/:codigo",
        async (c, next) => {
          // O servidor está saindo: o cliente vê erro de conexão e tenta de novo até o novo subir.
          if (encerrando) return c.body(null, 503);
          const origem = c.req.header("origin");
          if (origem === undefined || !config.origens.includes(origem)) return c.body(null, 403);
          await next();
        },
        upgradeWebSocket(
          (c) => {
            const ip = ipDe(
              c.req.raw.headers,
              getConnInfo(c).remote.address,
              config.cabecalhoIp,
              config.saltosProxy,
            );
            return conexao(normalizarCodigo(c.req.param("codigo") ?? ""), ip);
          },
          { onError: (e) => log.erro("ws", { mensagem: String(e) }) },
        ),
      );
    },
    /**
     * Marca o encerramento (upgrades novos recebem 503), fecha todos os sockets com
     * `reiniciando` (1012, o cliente volta sozinho), derruba quem não fechou no prazo curto e
     * resolve quando o `close` de cada um já rodou (o `sair` do cérebro, que enfileira o
     * `desconectou`), ou no prazo. O `close` só chega numa volta seguinte do laço: sem esperar,
     * as filas parariam antes de receber a saída.
     */
    encerrar() {
      encerrando = true;
      cancelarBatida?.();
      cancelarBatida = null;
      const abertos = new Set<WebSocket>([...wss.clients, ...sockets.keys()]);
      for (const raw of abertos) fechar(raw, FECHAMENTO.reiniciando);
      if (abertos.size > 0)
        deps.agendar(() => {
          for (const raw of abertos) if (raw.readyState !== raw.CLOSED) terminar(raw);
        }, PRAZO_FECHAR_LIMPO_MS);
      if (sockets.size === 0) return Promise.resolve();
      return new Promise<void>((resolver) => {
        const cancelarPrazo = deps.agendar(() => {
          aoEsvaziar = null;
          log.aviso("wsEncerrarPrazo", { sockets: sockets.size });
          resolver();
        }, PRAZO_ENCERRAR_MS);
        aoEsvaziar = () => {
          aoEsvaziar = null;
          cancelarPrazo();
          resolver();
        };
      });
    },
  };
}
