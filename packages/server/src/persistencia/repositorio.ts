import type { EstadoJogo, Evento } from "@bdv/domain";

/** Um jogo como o banco o devolve, antes do `retomar` (quem chama o `retomar` é o salão). */
export type RegistroJogo = {
  /** Montado campo a campo (spec §6.7): todos `offline`, `presencaDesde` = instante da carga. */
  estado: EstadoJogo;
  organizadorId: string;
  segredoTelao: string;
  apagado: boolean;
};

export type ResumoJogo = {
  codigo: string;
  nome: string;
  encerrado: boolean;
  rodadas: number;
  criadoEm: number;
};

/** Tempos em milissegundos; a conversão para `timestamptz` fica dentro de cada implementação. */
export type Repositorio = {
  criarJogo(p: {
    estado: EstadoJogo;
    organizadorId: string;
    segredoTelao: string;
    agora: number;
  }): Promise<"ok" | "codigoEmUso">;
  /** `null` = não existe. Um jogo apagado volta com `apagado: true`, sem gravar nada. */
  carregarJogo(codigo: string, agora: number): Promise<RegistroJogo | null>;
  /** Sem os apagados, mais novos primeiro. */
  listarJogos(organizadorId: string): Promise<ResumoJogo[]>;
  /**
   * Grava a diferença entre os dois estados e, pelos eventos, sessões e presença. `instantes[i]`
   * é quando o `eventos[i]` aconteceu (a fila junta numa gravação eventos de vários momentos);
   * sem ele, todos contam em `agora`.
   */
  gravar(
    anterior: EstadoJogo,
    novo: EstadoJogo,
    eventos: Evento[],
    agora: number,
    instantes?: readonly number[],
  ): Promise<void>;
  marcarApagado(codigo: string, agora: number): Promise<void>;
  trocarSegredoTelao(codigo: string, segredo: string): Promise<void>;
};

/** O banco não respondeu (fora do ar, pausado, sem conexão). Os outros erros sobem como são. */
export class BancoIndisponivel extends Error {
  constructor(causa?: unknown) {
    super("Banco indisponível", causa === undefined ? undefined : { cause: causa });
    this.name = "BancoIndisponivel";
  }
}
