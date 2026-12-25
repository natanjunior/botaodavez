import type { EstadoJogo, Evento, MensagemServidor } from "@bdv/domain";
import type { Log } from "../log.ts";
import type { Cliente, Dependencias, Gravador } from "./tipos.ts";

/** Dublês para os testes do cérebro e das camadas de cima. */

export type RelogioFalso = {
  agora(): number;
  /** Anda o relógio e dispara, em ordem de prazo, os agendamentos vencidos. */
  avancar(ms: number): void;
  agendar(fn: () => void, emMs: number): () => void;
  /** Quantos agendamentos ainda não dispararam nem foram cancelados. */
  pendentes(): number;
};

export function relogioFalso(inicio = 0): RelogioFalso {
  let atual = inicio;
  let sequencia = 0;
  const agenda = new Map<number, { quando: number; fn: () => void }>();
  return {
    agora: () => atual,
    agendar(fn, emMs) {
      sequencia += 1;
      const chave = sequencia;
      agenda.set(chave, { quando: atual + Math.max(0, emMs), fn });
      return () => {
        agenda.delete(chave);
      };
    },
    avancar(ms) {
      const alvo = atual + ms;
      for (;;) {
        let proximo: [number, { quando: number; fn: () => void }] | null = null;
        for (const item of agenda)
          if (item[1].quando <= alvo && (proximo === null || item[1].quando < proximo[1].quando))
            proximo = item;
        if (proximo === null) break;
        agenda.delete(proximo[0]);
        atual = Math.max(atual, proximo[1].quando);
        proximo[1].fn();
      }
      atual = alvo;
    },
    pendentes: () => agenda.size,
  };
}

export type ClienteFalso = Cliente & {
  enviadas: MensagemServidor[];
  fechadoCom: number | null;
  encerrado: boolean;
  responderPing: boolean;
};

export function clienteFalso(id: string, relogio: RelogioFalso): ClienteFalso {
  const cliente: ClienteFalso = {
    id,
    enviadas: [],
    fechadoCom: null,
    encerrado: false,
    responderPing: true,
    enviar(m) {
      cliente.enviadas.push(m);
    },
    fechar(codigo) {
      cliente.fechadoCom = codigo;
    },
    encerrar() {
      cliente.encerrado = true;
    },
    verificar(prazoMs, r) {
      if (cliente.responderPing) r.vivo();
      else relogio.agendar(() => r.morto(), prazoMs);
    },
  };
  return cliente;
}

export type ChamadaGravador = {
  anterior: EstadoJogo;
  novo: EstadoJogo;
  eventos: Evento[];
  agora: number;
};

export type GravadorFalso = Gravador & {
  chamadas: ChamadaGravador[];
  estadoSituacao: "ok" | "atrasada" | "falhou";
  estaVazia: boolean;
};

export function gravadorFalso(): GravadorFalso {
  const gravador: GravadorFalso = {
    chamadas: [],
    estadoSituacao: "ok",
    estaVazia: true,
    enfileirar(anterior, novo, eventos, agora) {
      gravador.chamadas.push({ anterior, novo, eventos, agora });
    },
    situacao: () => gravador.estadoSituacao,
    vazia: () => gravador.estaVazia,
  };
  return gravador;
}

export type LogFalso = Log & { linhas: { nivel: string; msg: string; dados?: unknown }[] };

export function logFalso(): LogFalso {
  const linhas: LogFalso["linhas"] = [];
  const escrever = (nivel: string) => (msg: string, dados?: Record<string, unknown>) => {
    linhas.push(dados === undefined ? { nivel, msg } : { nivel, msg, dados });
  };
  return { linhas, info: escrever("info"), aviso: escrever("aviso"), erro: escrever("erro") };
}

export type DepsFalsas = Dependencias & { relogio: RelogioFalso; log: LogFalso };

/** Ids `"id-1"`, `"id-2"`…, sorteio `0.5`, agendador do relógio falso e log que guarda as linhas. */
export function depsFalsas(
  sobrescritas: Partial<Omit<Dependencias, "log">> = {},
  relogio: RelogioFalso = relogioFalso(),
): DepsFalsas {
  let ids = 0;
  return {
    agora: () => relogio.agora(),
    sorteio: () => 0.5,
    novoId: () => {
      ids += 1;
      return `id-${ids}`;
    },
    agendar: (fn, emMs) => relogio.agendar(fn, emMs),
    ...sobrescritas,
    relogio,
    log: logFalso(),
  };
}
