import type { EstadoJogo, Evento, MensagemServidor, reduzir } from "@bdv/domain";
import type { Log } from "../log.ts";

/** Quem está do outro lado do socket, já provado pela `conexao` (Task 8). */
export type Credencial =
  | { papel: "jogador"; identidade: string; organizador: boolean } // organizador = JWT do dono deste jogo
  | { papel: "organizador" } // a mesa, já provada dona
  | { papel: "telao" };

export type Cliente = {
  readonly id: string;
  enviar(m: MensagemServidor): void;
  fechar(codigo: number): void;
  /** `terminate()`: derruba na hora, sem o handshake de fechamento (zumbi). */
  encerrar(): void;
  /** Ping imediato: chama `vivo()` no pong ou `morto()` se não houver pong em `prazoMs`. */
  verificar(prazoMs: number, r: { vivo(): void; morto(): void }): void;
};

export type Dependencias = {
  agora(): number;
  sorteio(): number;
  novoId(): string;
  agendar(fn: () => void, emMs: number): () => void; // devolve o cancelamento
  log: Log;
  /** Só para testes: o padrão é o `reduzir` do domínio. */
  reduzir?: typeof reduzir;
};

export type Gravador = {
  enfileirar(anterior: EstadoJogo, novo: EstadoJogo, eventos: Evento[], agora: number): void;
  situacao(): "ok" | "atrasada" | "falhou";
  vazia(): boolean;
};
